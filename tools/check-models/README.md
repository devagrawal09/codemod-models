# check-models

A codemod workflow that checks codemod-models' design rules and fails when any are broken.
It needs the 2.1 CLI (`codemod/semantic`, `codemod/files` `createFile`, `codemod/deps` `dependencies()`).
`env.sh` uses `.iso/codemod` by default. Set `CODEMOD_BIN` to use another CLI.

```sh
tools/check-models/check.sh .                          # report; exit 1 on violations
tools/check-models/check.sh . --param fix=imports      # also rewrite imports to the 2.1 layout
tools/check-models/check.sh . --param fix=comments     # also delete non-TSDoc comments (off by default)
node tools/check-models/tests/run.mjs                  # fixtures
tools/check-models/typecheck.sh                        # tsc against types/ (the 2.1 declarations)
```

`check.sh` runs `codemod workflow run -w tools/check-models/workflow.ts` with a temporary HOME, XDG
dirs and run store under `.iso/` (ignored by git), and telemetry off. Each violation is printed as
`file:line  rule  message`. The run's `Report` step holds the findings, counts by rule, and notes as JSON.

## Rules

| id | applies to | how |
|---|---|---|
| `workflow-imports` | a migration's `workflow.ts` | static, dynamic and `require` specifiers that aren't `codemod/*` or `@codemod-models/*` |
| `no-non-tsdoc-comments` | every `workflow.ts`, model package source, except emitted files | `comment` nodes not starting `/**`. Exempt: `/// <reference>`, `@ts-` pragmas. `fix=comments` deletes them |
| `no-helper-files` | migration packages, except emitted files | any file besides `workflow.ts`, tests, fixtures, README/`*.md`, package.json, codemod.yaml, tsconfig |
| `pieces-never-commit` | model package source | calls resolving through `symbols().definition` (aliases, namespaces, re-exports) to `commitChanges`, the staging `createFile` of `codemod/workflow`, `files.create`, or `.write` on a workflow file or a root from `parse()` |
| `no-model-cycles` | all packages | cycles in two graphs: `@codemod-models/*` source imports, and package.json declarations (`codemod/deps` `dependencies()`). Prints the cycle's path |
| `docker-knows-no-framework` | `packages/docker/*` | framework model imports and framework strings (`.next`, `.output`, `server.js`, `nitro`, …). Until that package exists, the rule does nothing and says where Docker code lives today |
| `no-package-manager-logic` | workflows, models, migration helpers | `shell` running npm/pnpm/yarn/bun/npx/pnpx/corepack; reading or editing a lockfile or package-manager config (not naming one in a detection list, see below); `files.read(package.json)` → `JSON.parse` → `JSON.stringify`/write, traced with `dataflow` |
| `no-direct-formatter` | same | `shell` running prettier/biome/oxfmt/eslint --fix/ruff format/rustfmt/… |
| `new-module-layout` | same | `codemod/main`, `codemod/langs/*`, lookups from `codemod/ast-grep`, `createFile`/`moveFile`/`deleteFile` from `codemod/ast-edit`, `commitChanges` outside `codemod/workflow`, `files.create`, the staging `createFile`. `fix=imports` rewrites the imports the way `codemod workflow upgrade` does |
| `pieces-inside-steps` | a migration's `workflow.ts` | calls into another package (by import, or by `symbols()` resolving into it) outside a `step`/`forEachFile`/`dependencyGraph` callback; local functions count by their `callGraph` callers |

Sources are `.ts`, `.mts` and `.tsx`. `.tsx` files are parsed and looked up as `tsx`.

## Emitted files

Some files are output that a model copies into the app, such as stand-ins and templates, not model
code. A package lists them in `codemod-models-check.json` at its root, with globs relative to the
package:

```json
{ "emitted": ["stand-ins/**", "src/next-compat/stand-ins.ts"] }
```

Emitted files are exempt from `no-non-tsdoc-comments` and `no-helper-files`. `rules/emitted.ts`
holds defaults for packages that have no such file yet (`packages/tanstack-start/1`). A package's
own file replaces its default. A config that doesn't parse is reported as a note.

## Lockfile and config names

A lockfile or package-manager config name in a string is flagged only when it is used to read or
change that file:

- **Directly:** the name is an argument of a content call, such as `files.read`, `readFileSync`,
  `createFile`, `rewrite*`, `edit*`, `replace*`, `parse*` or `write`.
- **Through dataflow:** `dataflow` (`uses` and `calls`, up to 6 hops) carries it there. For example:
  `const lock = "yarn.lock"; files.read(lock)`.

A name stops counting when it reaches any of these first:

- an array element, which is a detection list
- a presence call (`exists`, `list`, `find`, `some`, `includes`, `has`)
- a string literal type

So `["pnpm-lock.yaml", "yarn.lock"].find((f) => files.exists(f))`, the "which ecosystem is this"
check, isn't flagged. `files.read("pnpm-lock.yaml")` is. `shell` running a package manager is
always flagged.

A `shell` command is judged by its literal text, the string literals that `dataflow` traces into its
`${…}` values, and the `case "…":` it sits under. So `case "prettier": return shell\`${bin} --write\``
counts.

Notes in the report are not violations:

- the docker no-op
- fixes that could not apply
- previews of `pieces-inside-steps` and `pieces-never-commit` on a migration's own helpers. Once those
  helpers move into models, the previews become violations.

## Layout

- `workflow.ts`: the steps, the cycle search on their results, and the report.
- `scan.ts`: per-file checks (the `forEachFile` callback). `rules/*.ts` hold one rule or a pair each.
- `tests/fixtures/<case>`: one small repo per rule, with positive and negative cases.
- `types/`: the 2.1 declarations (`types/PROVENANCE`). `tsconfig.json` maps `codemod/*` to them.
  `languageServer` isn't declared there yet. It is moving from `codemod/workflow` to `codemod/semantic`.
- `tests/expected.json`: every finding as `file:line rule`, exact. For fix cases, the fixed files are
  in `<case>.expected/`.
