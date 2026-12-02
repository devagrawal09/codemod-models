# Handoff: Pydantic framework models and the 1-to-2 migration

## Goal

Dev asked: "Keep building more models for more frameworks, including non js. Test migration workflow on more oss apps." This thread built the Python Pydantic models in github.com/devagrawal09/codemod-models, following `/mnt/project-files/framework-models/CONVENTIONS.md`:

- `packages/pydantic/1`: `@codemod-models/pydantic-1`, the read side and edits for Pydantic 1. It also reads `pydantic.v1` on 2.x.
- `packages/pydantic/2`: `@codemod-models/pydantic-2`. It covers Pydantic 2 plus `pydantic_core` and `pydantic_settings`, and has rewrites for the deprecated 1.x-style APIs.
- `packages/pydantic/1-to-2`: `@codemod-models/pydantic-1-to-2`. This is the migration workflow, and it uses both majors.

## Done

Everything is pushed to `main` on github.com/devagrawal09/codemod-models. There are no PRs, as Dev's rules require. Commits are authored as Dev Agrawal with no attribution.

| Commit | What |
| --- | --- |
| `4598764` | Pydantic 2 model; Pydantic 1 receivers resolved through assignments |
| `a664c00` | Pydantic 1 to 2 migration; Pydantic 2 keeps replacement names when `findDeprecated` runs before `replaceDeprecated`; root README rows |

The Pydantic 1 model came in an earlier commit by this thread on the same branch; see `git log -- packages/pydantic/1`.

Specs, all passing at a664c00:

| Package | Specs |
| --- | --- |
| pydantic/1 | 98 |
| pydantic/2 | 103 |
| pydantic/1-to-2 | 41 |

Typecheck is clean for all three.

### Real-project test: Netflix Dispatch

- Commit `5db6052d`, Pydantic 1.10.21, 690 Python files.
- Run time: 465 s on the engine 2.1 debug build. That breaks down as find 0.2 s, Pydantic 1 rewrites 152 s, Pydantic 2 deprecations 312 s, bump 0.2 s.
- Files changed: 159 (157 `.py`, plus `requirements-base.in` and `requirements-base.txt`, which now say `pydantic>=2,<3`).
- 24 places were left for a person:
  - 9 `pydantic.color.Color`
  - 4 un-annotated fields (for example `correct = bool`)
  - 3 `constr` lookahead patterns
  - 2 `always=True` validators on inherited fields
  - 2 Pydantic 2 validators
  - 1 `json_encoders`
  - 1 `parse_raw` and 1 `parse_obj` on an unresolved receiver
  - the compiled `requirements-base.txt`, which needs recompiling
- All 157 changed files compile.
- One manual fix was applied, the same one Dispatch's team made: `NameStr` pattern `^(?!\s*$).+` became `^.*\S.*$`. With that fix, 137 of the 147 changed `src/dispatch` modules import under pydantic 2.14.4.
  - 9 of the rest fail inside blockkit 1.5.2, a Pydantic 1-only dependency. The migration doesn't flag dependencies.
  - 1 is the listed `correct = bool` field.

## Calls made (Dev hasn't been asked; told in the report)

- PydanticValueError and the other v1 error classes stay on `pydantic.v1.errors`.
- `ValidationError([ErrorWrapper(...)], model=M)` becomes `ValidationError.from_exception_data(M.__name__, [...PydanticCustomError("value_error", str(exc))...])`. It is rewritten only when the locations are literal; otherwise it is listed for a person.
- A post `@root_validator` gets `skip_on_failure=True`. `Optional` and `Any` fields with no default get `= None`. Un-annotated literal fields get the type Pydantic 1 inferred.
- `always=True` becomes `Field(validate_default=True)` only for the model's own fields. `"*"` and inherited fields are listed for a person.
- `.dict(skip_defaults=)` becomes `exclude_unset=`.
- Moves `regex` to `pattern`, and `min_items`/`max_items` to `min_length`/`max_length`. Lookaround and backreference patterns are listed for a person.
- The version becomes `>=2,<3`, or `^2` in a Poetry table. The `dotenv` extra is replaced by `pydantic-settings`, which is added where `BaseSettings` is used. Hash-pinned lines, compiled requirements files and lockfiles are listed for regenerating.
- `pydantic.color` is left in place (deprecated, still works). `__root__` and the Constrained* classes are listed for a person.

## Not done

- No migration run on a second OSS project.
- No timing on a release engine build; there is no release build at `/home/user/codemod/target`.
- Dependencies that only support Pydantic 1 (like blockkit) are not detected. That needs Python metadata in `codemod/deps`.
- The Color to `pydantic_extra_types.color` move, `json_encoders` to serializers, and Constrained* classes to `Annotated` are all left for a person.

## Decisions waiting on Dev

None asked. Possible follow-ups, with my picks:
1. Rewrite `constr`/`conint` to `Annotated[..., StringConstraints(...)]`, as Dispatch's team did, or keep `constr`, which still works. My pick: keep it.
2. Move `pydantic.color.Color` to `pydantic_extra_types`, which adds a dependency, or leave it with a deprecation warning. My pick: leave it, and offer the move as an option.

## Resume

```sh
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models && npm install
# engine: codemod/codemod branch engine/2.1 (draft PR #2533)
cd ../codemod && git checkout engine/2.1 && cargo build -p codemod
export CODEMOD_BINARY=$PWD/target/debug/codemod
cd ../codemod-models/packages/pydantic/1-to-2 && node --test "tests/**/*.test.ts"   # also in ../1 and ../2
npx tsc -p tests/tsconfig.json --noEmit
# run on a project
git clone https://github.com/Netflix/dispatch && cd dispatch && git checkout 5db6052d
$CODEMOD_BINARY workflow run -w /path/to/codemod-models/packages/pydantic/1-to-2/workflow.ts -t . --allow-dirty --no-interactive
$CODEMOD_BINARY workflow status --id <run id> --format json   # leftForYou
```

## Known 2.1 gaps

These are in each package's `GAPS.md`:
- `codemod/deps` has no Python manifests or lockfiles.
- `typeOf` returns a string and doesn't follow `Self`.
- There is no `evaluate()` and no per-file Python import table.
- `code()` refuses an assignment in a statement's place.
- `insertAfter` adds a line rather than a list item.
- `code("(...)")` parses as a tuple.
- `ensureImport` has three problems:
  - it doesn't merge into an existing `from m import`, and its insertion overlaps a removal
  - it keeps hidden per-file state, so it gives fresh names like `field_validator2`, or a null edit for a second request to the same module
- forEachFile callbacks can't capture inner functions, and captures must be JSON.
- The workflow body can't use modules that import `codemod/files`.
- The debug build is slow: 7.8 min for 690 files.

## Where things live

- Code: codemod-models `packages/pydantic/{1,2,1-to-2}`. Each has a README.md and a GAPS.md, and the 1-to-2 README has the Dispatch result.
- Working notes: `/mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2RRpcgeP8WDGzQsAceJA7UN8/working-notes.md`
- Scratch (lost when the container goes): `/tmp/claude-0/dispatch-run` holds the migrated Dispatch; `dispatch-fixed` holds it with the regex fix; `dvenv` is the Pydantic 2 venv.
