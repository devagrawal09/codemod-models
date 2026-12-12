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
npm run check:node-caches                             # AST-handle lifetime check (also runs before npm test)
```

`check.sh` runs `codemod workflow run -w tools/check-models/workflow.ts` with a temporary HOME, XDG
dirs and run store under `.iso/` (ignored by git), and telemetry off. Each violation is printed as
`file:line  rule  message`. The run's `Report` step holds the findings, counts by rule, and notes as JSON.

## Rules

| id | applies to | how |
|---|---|---|
| `workflow-imports` | a workflow package's `workflow.ts` | static, dynamic and `require` specifiers that aren't `codemod/*` or `@codemod-models/*` |
| `no-non-tsdoc-comments` | every `workflow.ts`, model package source, except emitted files | `comment` nodes not starting `/**`. Exempt: `/// <reference>`, `@ts-` pragmas. `fix=comments` deletes them |
| `no-helper-files` | workflow packages, except emitted files | any file besides `workflow.ts`, tests, fixtures, README/`*.md`, package.json, codemod.yaml, tsconfig, `codemod-models-check.json` |
| `pieces-never-commit` | model package source | calls resolving through `symbols().definition` (aliases, namespaces, re-exports) to `commitChanges`, the staging `createFile` of `codemod/workflow`, `files.create`, or `.write` on a workflow file or a root from `parse()` |
| `no-model-cycles` | all packages | cycles in two graphs: `@codemod-models/*` source imports, and package.json declarations (`codemod/deps` `dependencies()`). Prints the cycle's path |
| `docker-knows-no-framework` | `packages/docker/*` | framework model imports and framework strings (`.next`, `.output`, `server.js`, `nitro`, …). Until that package exists, the rule does nothing and says where Docker code lives today |
| `no-package-manager-logic` | workflows, models, migration helpers | `shell` running npm/pnpm/yarn/bun/npx/pnpx/corepack; reading or editing a lockfile or package-manager config (not naming one in a detection list, see below); `files.read(package.json)` → `JSON.parse` → `JSON.stringify`/write, traced with `dataflow` |
| `no-direct-formatter` | same | `shell` running prettier/biome/oxfmt/eslint --fix/ruff format/rustfmt/… |
| `new-module-layout` | same | `codemod/main`, `codemod/langs/*`, lookups from `codemod/ast-grep`, `createFile`/`moveFile`/`deleteFile` from `codemod/ast-edit`, `commitChanges` outside `codemod/workflow`, `files.create`, the staging `createFile`. `fix=imports` rewrites the imports the way `codemod workflow upgrade` does |
| `model-knows-only-itself` | framework, tool and concept models (emitted files included) | see below |
| `pieces-inside-steps` | a workflow package's `workflow.ts` | calls into another package (by import, or by `symbols()` resolving into it) outside a `step`/`forEachFile`/`dependencyGraph` callback. Local functions count by their call sites: `callGraph` callers, else calls among `symbols().references` (for `const f = () => …`). The message names where the chain leaves the steps |
| `no-module-node-caches` | package sources (standalone npm check above) | TypeScript types and direct writes for module bindings, static class fields, and locals captured by functions returned from a module-level IIFE. Flags `SgNode` or `SgRoot` even through aliases, collections and nested records. Keep handles in a callback or store data such as file paths and ranges and resolve them again. This is not whole-program flow analysis. |

Sources are `.ts`, `.mts` and `.tsx`. `.tsx` files are parsed and looked up as `tsx`.

## Packages

A package is a directory with a package.json at either:

- `packages/<name>`: flat, as workflow packages are (`packages/next-16-to-tanstack-start-1`)
- `packages/<framework>/<version>`: models (`packages/next/16`)

Its `codemod-models-check.json` may say:

```json
{ "kind": "workflow", "framework": "tanstack-start", "aliases": ["start"], "modules": ["@tanstack/*-start"], "builtOn": ["vite"], "emitted": ["stand-ins/**"] }
```

`kind` is one of `workflow`, `framework`, `library`, `tool` or `concept`. A `library` model describes one
library's API (`jsonwebtoken/9`, Node's `node:crypto` as `node/24` with `"modules": ["node:**"]`).
`modules` lists the specifier globs of the subject; it defaults to `<subject>` and `<subject>/**`. Without it, the kind is decided in
this order:

1. `DEFAULT_KINDS` in `rules/packages.ts` (docker is a tool)
2. a workflow, when the directory name has `-to-` or the package has a root `workflow.ts`
3. otherwise a framework model

`framework` defaults to the `<framework>` directory, else the package name without its scope and
version. `DEFAULT_CONFIG` stands in for packages that have no file yet. The Report step lists every
package with its kind and where the kind came from.

## model-knows-only-itself

A framework model knows only:

- its own framework
- the frameworks it really depends on, as `builtOn`. By default these are derived from the
  required dependencies and peers of the framework's npm package (`SUBJECT_PACKAGES` in
  `rules/frameworks.ts`, read from the npm registry). The model's own package.json dependencies on
  real packages count too. A config `builtOn` replaces the derived list. For example,
  `@tanstack/react-start` requires `@tanstack/react-router` and `react`, so tanstack-start is
  built on tanstack-router and react. It isn't built on tanstack-query: Start doesn't depend on
  Query. Optional peers are integrations, not dependencies, and don't count.
- its `aliases`

Anything else is another framework: every framework a model in the repo is about, and those
`rules/frameworks.ts` knows (`next` owns `next`, `next/**`, `@next/**`; `remix` owns
`@remix-run/**`, …).

In a framework model's source the rule flags:

- **Model imports:** imports and package.json declarations of the model of a framework it doesn't
  depend on. Models of `builtOn` frameworks, tool models and concept models are fine. Import
  cycles stay forbidden (`no-model-cycles`).
- **Specifiers:** module specifiers of another framework, imported, held in a string, or embedded in
  generated code (`from "next/link"`).
- **Public names:** names that name another framework. That covers exported declarations,
  `export { x as y }`, `export * as ns`, and the keys of objects that an exported function
  returns (`nextCompat: {…}`).
- **Paths:** files and directories named after another framework (`src/next-compat/`).

Tool and concept models may not import framework models.

**Library models** follow the same rules: they know only their own library and its `builtOn`, and may
import tool, concept and `builtOn` models. Other models are matched against a library by module
specifier only. That covers imports, `require()`, embedded code, and strings with a subpath or
scheme (`"jsonwebtoken/sign"`, `"node:crypto"`). Identifiers, paths and bare words never match a
library, because library names are often ordinary words: `node` in `nameNode`, `glob` in
`SOURCE_GLOB`, `ws`, `validator`, `signature`.

Emitted files are checked too: what a model copies into apps is its knowledge.

**Weak evidence** is a bare name as a whole string (`"react"` in a label table), or a public name
whose only framework word is also English (`next` in `nextInChain`, `usesNext`). It counts only
when the same package has strong evidence for that framework. Weak hits that don't count are listed
in a note.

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

- files that tree-sitter can't fully parse (it has `ERROR` nodes); syntax checks there may miss or
  misplace things. A `pieces-inside-steps` call that sits inside a parse error is a note, not a
  violation.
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
