# Handoff: SQLAlchemy models by major

## Goal

Dev asked to "keep building more models for more frameworks, including non js" and to "test migration workflow on more oss apps". This thread built three SQLAlchemy packages (Python) in github.com/devagrawal09/codemod-models:

- `@codemod-models/sqlalchemy-1`: the 1.x model, written against 1.4.
- `@codemod-models/sqlalchemy-2`: the 2.x model.
- `@codemod-models/sqlalchemy-1-to-2`: the migration workflow, which uses both models.

It then tested the migration on a real open-source app, Mealie, on SQLAlchemy 1.4.

The packages follow /mnt/project-files/framework-models/CONVENTIONS.md: one model per major, each model knows only its own major, and only public jssg APIs are used. The work targets engine 2.1 (branch engine/2.1, draft PR #2533) with no engine changes.

## Done (all on codemod-models `main`, pushed, nothing pending)

| Commit | What |
| --- | --- |
| 738409b | `packages/sqlalchemy/1`: SQLAlchemy 1.x model |
| 7b6ed07 | `packages/sqlalchemy/2`: SQLAlchemy 2.x model |
| f283889 | `packages/sqlalchemy/1-to-2`: the migration, plus fixes Mealie turned up in the models (see below) |
| 0af6ad8 | Root README rows for the three packages |

- No PRs were opened, and there are no other branches.
- The working tree is clean.
- Commits are authored as Dev Agrawal and carry no Claude attribution.

### Specs (all passing)

- sqlalchemy-1: 61
- sqlalchemy-2: 78
- sqlalchemy-1-to-2: 64. The full run takes about 1 minute.

### Mealie result

The test target was Mealie at 91cd009, the last commit on SQLAlchemy 1.4. It has 54 files that import SQLAlchemy. The human upgrade was 9e77a9f36: 86 files, typed models, and every query rewritten.

| Run | Time | Files | Left for you | Tests on SQLAlchemy 2.0.1 + Alembic 1.9.2 |
| --- | --- | --- | --- | --- |
| default | 42s | 9 | poetry.lock, and the Alembic version | 379 pass, 21 skip, 1 fail (same as 1.4) |
| `typed=true select=true types={"GUID":"uuid:UUID"}` | 53s | 41 | also 2 queries on `cls` / `relation_cls` | 379 pass, 21 skip, 1 fail |

- The 1 failure is `test_ldap_authentication_mocked`. The `ldap` module isn't installed in this environment, and it fails the same way on 1.4.
- The typed run gave 253 columns `mapped_column` and 71 relationships `Mapped`. It turned 22 of 41 `.query(` calls into `select()`.

### Fixes made while testing on Mealie

- **Model 1:** `holdsOf` now follows a session factory called through `self` (`self.session_maker()`). It also gives rows for iteration in comprehensions and over `fetchall()`, `fetchmany()` and `all()`.
- **Model 2:** `queryToSelect` adds `.unique()` after a join on one class, because Query deduplicated objects. It now throws for a single entity that may be a class or a column, because that decides between `scalars()` and `execute()`.
- **Migration:**
  - Engine executions consumed in comprehensions or for loops are wrapped in `with engine.begin()`, and multi-line statements are re-indented.
  - A `text` import is no longer added when the execution is left for you.
  - `ImmutableProperties` becomes `ReadOnlyProperties`, and `LegacyRow` and `LegacyCursorResult` become `Row` and `CursorResult`.
  - A non-`Mapped` annotation on a relationship, `column_property`, `deferred` and so on is wrapped in `Mapped[...]`. A bare annotation on a mapped class adds `__allow_unmapped__ = True`.
  - The `types` param names the Python type of a custom column type.
  - Model error messages now use relative paths.

## Not done

- Dispatch (/home/user/oss/dispatch, the container is not persistent) was not run. It was a possible second OSS target.
- The migration was not tested against SQLAlchemy 2.0.58 with Mealie. Only the pinned 2.0.1 and Alembic 1.9.2 were used, to match the human upgrade.
- CONVENTIONS.md was not updated with what Python taught us, such as the text-only manifest bump and the requirement gating.
- With `select=true`, queries on `self.session` aren't recognized when the session's type comes from a base class in another file. They are left as `session.query()`, which 2.0 still runs.

## Decisions waiting on Dev (none blocking)

1. **`connect()` blocks that write without committing.** They become `with engine.begin()`, which commits once at the end, not after each statement. My pick is to keep this. The alternative is to leave them with a message.
2. **Dotted string loader paths.** `joinedload("a.b")` becomes `defaultload(A.a).joinedload(B.b)`, which is exactly how 1.x read it. My pick is to keep this. The alternative is `joinedload(A.a).joinedload(B.b)`, which loads more eagerly than before.
3. **Typed and `select()` are opt-in.** My pick is to keep them opt-in, because they are 2.0 style, not 2.0 requirements.

## Resume

```bash
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models
npm install                                    # links the workspace packages
# needs the codemod CLI from engine/2.1
export CODEMOD_BINARY=~/codemod/target/debug/codemod
cd packages/sqlalchemy/1-to-2 && npm test && npm run typecheck   # same in ../1 and ../2

# Mealie run
git clone https://github.com/mealie-recipes/mealie && cd mealie && git checkout 91cd00976
$CODEMOD_BINARY workflow run -w ../codemod-models/packages/sqlalchemy/1-to-2/workflow.ts -t . --no-interactive
#   opt-in: --param typed=true --param select=true --param 'types={"GUID":"uuid:UUID"}'
# tests: a Mealie venv (poetry install), then
uv pip install --python .venv/bin/python "SQLAlchemy==2.0.1" "alembic==1.9.2"
.venv/bin/python -m pytest tests -q -p no:cacheprovider
```

## Known issues and 2.1 gaps

See packages/sqlalchemy/1-to-2/GAPS.md, and the GAPS.md in ../1 and ../2. In short:

- **Manifests:** `codemod/deps` reads npm only, and there's no TOML or requirements grammar. So the requirement is rewritten as text with `file.write(..., {check:false})`.
- **`ensureImport`:**
  - It never merges into an existing import.
  - A repeated ask for the same name gets an alias.
  - New imports come out in a different order between runs.
  - Attribute names count as taken.
- **Templates:** holes take expressions only, so `generic_type` annotations and `keyword_argument` places need text or a rebuilt call. `insertAfter` of a keyword argument inserts a statement.
- **Workflow checks:** they force helpers out of `workflow.ts`, and `forEachFile` callbacks can't share state.
- **File names** arrive absolute in step messages.
- **Analysis:** definitions stop at installed packages, and there's no value tracking.

## Where things live

- **Code:** codemod-models `main`, packages/sqlalchemy/{1,2,1-to-2}. Each has a README.md and GAPS.md. The 1-to-2 README has the Mealie table.
- **This doc:** /mnt/project-files/handoff/sqlalchemy-models-by-major.md, with a copy at packages/sqlalchemy/HANDOFF.md.
- **Lost with the container:** the Mealie checkouts and test logs under /home/user/oss. The numbers above are the record.
