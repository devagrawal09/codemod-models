# @codemod-models/js-modules-cjs-to-esm

Moves simple CommonJS `.js` files to ES modules, all or nothing per file, and flags the callers that still
`require()` a file it moves. It reads and writes with [`@codemod-models/js-modules-1`](../1).

It rebuilds, on the model, Dot's standalone `commonjs-to-esm` codemod (batch 5, the latest; batches 1 and 3
are older). All of its fixtures are this package's specs, unchanged, each run twice; all match:

- 22 transform fixtures (`tests/fixtures`, Dot's `tests/`)
- 9 caller audit fixtures (`tests/audit-fixtures`, Dot's `audit-tests/`), both ways Dot ran them: flagging
  callers alone (`expected/`), and the whole workflow (`expected/` with `workflow-expected/` over it)
- 1 workflow fixture (`tests/workflow-fixtures`, Dot's `workflow-tests/`: TypeScript and JSX callers)

```bash
codemod workflow run -w packages/js-modules/cjs-to-esm/workflow.ts -t /path/to/repo
```

## What it does

1. **Flag callers.** In every JavaScript, JSX and TypeScript file (not `node_modules`, `dist`, `build`,
   `.git`), each relative `require()` that resolves (as `require` does: extension, directory `main`,
   `index`) to a `.js` file step 2 will move gets a comment before its argument:
   `require(/* TODO(codemod-cjs-to-esm): Review this CommonJS load before using the ESM target (fn.js); migrate the caller to import or keep a CJS entry point. */ './fn.js')`.
   A file with that comment anywhere is left as it is.
2. **Move `.js` files.** A file moves only if everything CommonJS in it can:
   - a leading block of `require`s: `require("x");` to `import "x";`, `const x = require("x")` to
     `import x from "x";`, plain destructuring to `import __cjsModule from "x"; const { a } = __cjsModule;`
     (and no load after it, since destructuring can run getters). Specifiers must be builtins, packages or
     relative `.js`/`.cjs` paths.
   - top-level `module.exports = v` to `export default v;` and `exports.x = v`/`module.exports.x = v` to
     `export const x = v;` (through `__cjsExport` when the file already uses `x`).
   - `__dirname` and `__filename` reads: a shim from `import.meta.url` above the first statement, after the
     shebang, directives and comments.

   Anything else keeps the file CommonJS: a require that isn't in the leading block, dynamic, JSON or
   extensionless; computed, compound, nested or repeated exports; `module.exports` and named exports
   together; `require.resolve`/`cache`/`main`; other `module` uses; `this` at the top level or in a sloppy
   function, top-level `return`, `with`, `delete x`, `arguments`, `eval`; ESM syntax already there.
3. **`"type": "module"`.** For each package.json without a `"type"`, when a file under it moved, no caller
   under it was flagged, every `.js` file it owns (not those of nested packages) is ESM, and it holds no `.ts`
   or `.tsx` sources, it adds `"type": "module"` (a JSON edit; no package manager). Dot's workflow fixtures
   allow it: their one package.json (`directory-main`) has a flagged caller, and keeps its text.

The run's output: `converted` (files), `callers` (flagged files and the targets they load), `leftForYou`
(files with CommonJS that stayed, with the reason: a model hazard kind, `unmoved-require`,
`unmoved-export`, `module-reference`, `dirname-use`, `unsafe-name:<name>`, `default-and-named`,
`export-reassigned`, `flagged`) and `packages` (package.json files set to `"type": "module"`).

## Helpers

`src/index.ts` exports `convertFile(root)` (`{ changes, converted, reason }`), `flagCallers(root, path,
converts?)` (`{ changes, targets }`), `willConvert(path)`, `isCandidate(path)`, `setModuleType(jsonRoot)`,
`CALLER_TODO` and `EXCLUDED_DIRS`.

## Tests

```bash
npm test        # tests/fixtures.test.ts, tests/audit.test.ts (audit and workflow fixtures), tests/workflow.test.ts
npm run typecheck
```
