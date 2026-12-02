# Handoff: Zod models by major

Updated Dec 2, 2026. All work is pushed and nothing is running.

## Goal

Build Zod framework models for the public monorepo `devagrawal09/codemod-models`, following `/mnt/project-files/framework-models/CONVENTIONS.md`:

- One package per major: `@codemod-models/zod-3` and `@codemod-models/zod-4`. Each one reads only its own major.
- A migration package, `@codemod-models/zod-3-to-4`, that uses both.
- Only jssg public APIs.
- Specs written as readable executable specs, one rule per test.
- A README and a GAPS.md in each package.

Afterwards, Dev said yes to running the Zod 4 cleanup on a new codemod-app branch, with no PR.

## Done

### codemod-models (main, pushed)

Repo: https://github.com/devagrawal09/codemod-models. The three commits are authored and committed by Dev Agrawal.

| Commit | Package | Specs |
| --- | --- | --- |
| `af16929` | `packages/zod/3`: `@codemod-models/zod-3` | 45 |
| `647aae1` | `packages/zod/4`: `@codemod-models/zod-4` | 50 |
| `8aa1c15` | `packages/zod/3-to-4`: `@codemod-models/zod-3-to-4`, plus the root README rows | 30 |

- **zod-3** reads schemas, object shapes (extend, merge, pick, omit, spreads), refinements, transforms, error customisations (`required_error`, `invalid_type_error`, `message`, `errorMap`, `setErrorMap`, refine params functions), ZodError uses, issue codes, inferred types and type references.
- **zod-4** reads the same for Zod 4, including `zod/mini` check functions, `error` params, `z.config` and the `z.treeifyError`, `z.flattenError`, `z.formatError` and `z.prettifyError` functions. It also writes:
  - `useRootImport`: `zod/v4` becomes `zod`, and `zod/v4/mini` becomes `zod/mini`.
  - `findDeprecated` and `replaceDeprecated`:
    - `.strict()` and `.passthrough()` become `z.strictObject` and `z.looseObject`.
    - `message` becomes `error`.
    - String format methods become top-level formats, for example `z.string().email()` becomes `z.email()`.
    - `.merge(X)` becomes `.extend(X.shape)`.
    - `isOptional` and `isNullable` become `safeParse` checks.
    - `nativeEnum` becomes `enum`.
    - `err.format()` and `err.flatten()` become `z.formatError(err)` and `z.flattenError(err)`.
    - `ZodIssueCode.X` becomes a string.
- **zod-3-to-4** has a `workflow.ts` that runs four steps:
  1. Find the packages whose zod is 3.
  2. Run `migrateFile` on their files.
  3. Run zod-4's `replaceDeprecated`.
  4. Bump zod to `^4.0.0`.

  It returns `leftForYou` as a list of `file:line: api: reason`. It also exports the helpers `migrateImports`, `migrateErrorParams`, `migrateErrorMembers`, `migrateIssueCodes`, `migrateSchemas`, `migrateTypes` and `findManualSteps`.

Each package has a README (API table and before/after examples) and a GAPS.md.

### codemod-app (branch pushed, no PR)

- Branch: https://github.com/codemod/codemod-app/tree/claude/project-thread-ovy0dd
- Commit `8c97d0b`, authored by Dev, is the raw output of the zod-4 cleanup on main at `11f5830`. It touches 236 files: 205 imports moved to `zod` and 551 deprecated calls replaced, in 47s.
- Counts by API: `.strict()` 281, `message` 96, `.uuid()` 64, `.url()` 60, `.passthrough()` 32, `.merge()` 10, `.email()` 3, `ZodIssueCode` 3, `.datetime()` 2.
- Skipped, because their package declares no zod (the model's strict version check):
  - `apps/benchmark-worker/tsdown.config.ts`
  - `packages/db/src/arc-schema.ts`
  - `tooling/pot/enable-azure-guest-updates.mjs`
  - `tooling/pot/model-routing-acceptance.mjs`
- Checks run on that commit:
  - Per-package `tsc` is clean everywhere except `apps/pot-guest`. Its private GitHub deps (`@earendil-works/*`) return 403 through this sandbox's proxy. The API package's errors also come only from pot-guest imports.
  - oxlint is clean.
  - Tests that pass: API 2,003, Next.js 775, validators 173, website 107, auth 36, marketing-shell 14, arc-agent 12, and pot-protocol.
  - Worker (3 suites, missing env vars) and benchmarks (5 suites, generated catalog and JSX parse) fail exactly the same way on main.

## Not done

1. **Formatting the codemod-app branch.** oxfmt flags 37 of the changed files. The fix is saved as a patch that applies cleanly to `8c97d0b`. I couldn't commit it here because the pre-commit hook runs a repo-wide `turbo run typecheck`, which fails in this sandbox on pot-guest's deps, and skipping the hook was not allowed. On a normal machine:
   ```sh
   cd codemod-app && git fetch origin && git checkout claude/project-thread-ovy0dd
   pnpm format:fix     # or: git apply /mnt/project-files/handoff/zod-models-by-major/codemod-app-oxfmt.patch
   git commit -am "Format the Zod 4 cleanup's output with oxfmt" && git push
   ```
2. **The 35 call sites left for a person** on the codemod-app branch are listed in `codemod-app-left-for-a-person.txt`:
   - 26 are `.superRefine()` calls. Their `ctx.addIssue` calls need reviewing for Zod 4 (`fatal` becomes `continue: false`, and `ctx.path` is gone).
   - 9 are `.strict()` calls not made directly on `z.object()`. Most are `.omit(...).strict()` or `.extend(...).strict()`. Zod 4 still has `.strict()`; it's deprecated.
3. **Not published to npm.** The packages are at 0.1.0 in the monorepo, the same as the others.

## Decisions waiting on Dev

1. **Naming the other major.** One `zod` package ships both majors: zod 3.25 has `zod/v4`, and zod 4 has `zod/v3`. So each model names the other major's subpaths, only to exclude them.
   - Options: (a) keep this small deviation from CONVENTIONS; (b) make each model blind to subpaths and accept misreads on 3.25 and 4.x.
   - My pick: (a).
2. **uuid → guid.** Zod 4's `.uuid()` is RFC 9562 strict, so the migration writes `.guid()` by default to keep Zod 3's behaviour. `migrateFile(root, { uuid: "uuid" })` keeps `.uuid()` instead. On codemod-app (already on Zod 4), the zod-4 cleanup turned `z.string().uuid()` into `z.uuid()`, which keeps the behaviour the app has today.
   - My pick: keep guid as the default.
3. **Listing instead of throwing.** CONVENTIONS says edit helpers throw when they can't do their job. The zod migration helpers and `replaceDeprecated` skip what they can't rewrite and list it (`findManualSteps` and `findDeprecated` with `fixable: false`), so a run finishes and reports.
   - Options: keep this, or add a `strict: true` option that throws.
   - My pick: keep listing.
4. **What to do with the codemod-app branch.** Open a PR after formatting (Dev hasn't said yes to a PR), fold it into the Next.js to Start stack, or keep it as a demo.
   - My pick: format it, then open a separate small PR, because it's independent of the Start migration.

## Resume

```sh
# models
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models
# needs ../codemod checked out on engine/2.1 and built (cargo build -p codemod) for the file: link and the test binary
npm install
cd packages/zod/4 && CODEMOD_BINARY=../../../../codemod/target/debug/codemod npm test && npx tsc -p tsconfig.json
cd ../3-to-4 && codemod workflow validate -w workflow.ts

# re-run the Zod 4 cleanup on a codemod-app checkout
codemod workflow run -w /mnt/project-files/handoff/zod-models-by-major/codemod-app-zod4-cleanup-workflow.ts --target path/to/codemod-app --no-interactive
#   (that script imports the zod-4 model by absolute path, /home/user/codemod-models/...; change the import to
#    "@codemod-models/zod-4" or your path. packages/zod/4/examples/zod-4.ts is the packaged equivalent.)

# migrate a Zod 3 app
codemod workflow run -w codemod-models/packages/zod/3-to-4 --target path/to/app
```

In codemod-app, typecheck per package with node 24 (`/opt/node24/bin` here). Set `npm_config_verify_deps_before_run=false` when `apps/pot-guest`'s deps can't install. Without it, turbo's parallel installs fail with "Exec format error".

## Known issues and gaps

Each package's GAPS.md has the details. The main jssg gaps:

- `insertBefore` adds no comma before a list's only item. The workaround mutates the returned Edit.
- A raw `{ startPos, endPos, insertedText }` edit fails in `commitChanges` ("has no file"). The workaround mutates an ast-edit Edit.
- `code` template holes reject type nodes. The workaround uses `remove()` for `ZodType`'s Def argument.
- `codemod/deps` is workflow-only, so the models don't load in plain `jssg run` transforms.
- Model factories must be called inside each `forEachFile` callback, because callbacks run in separate isolates.
- No `dependencies().ownerOf(path)`. The 3-to-4 workflow walks `packages({ all: true })` itself.
- ZodError detection is flow-based (safeParse results, `instanceof`, annotations), not type-based, so a ZodError passed through an untyped helper is missed.

Migration behaviour it doesn't rewrite or list:

- `z.number()` rejecting `Infinity`.
- Array `.nonempty()` typing.
- `unknown`/`any` object fields becoming optional in inferred types.

## Artifacts

- Models: `devagrawal09/codemod-models`, under `packages/zod/{3,4,3-to-4}`.
- codemod-app branch: `codemod/codemod-app`, branch `claude/project-thread-ovy0dd`.
- `/mnt/project-files/handoff/zod-models-by-major/`:
  - `codemod-app-oxfmt.patch`
  - `codemod-app-zod4-cleanup-workflow.ts`
  - `codemod-app-left-for-a-person.txt`
- Working notes: `/mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2RKJBXtTCxbLCa4cJW2QbNHF/working-notes.md`
- Conventions: `/mnt/project-files/framework-models/CONVENTIONS.md`
- Copy of this doc: `docs/handoff/zod-models-by-major.md` on codemod-models main.
