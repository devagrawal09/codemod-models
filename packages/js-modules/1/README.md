# @codemod-models/js-modules-1

JavaScript's two module systems, CommonJS and ES modules, as Node loads them. It reads a file's module kind,
its `require()` calls and CommonJS exports, `__dirname` and `import.meta`, its imports and exports, how its
relative specifiers resolve, and what in it stands between CommonJS and ESM. Its edits move one piece at a
time: a require to an import, an export assignment to `export`, `__dirname` to `import.meta`, a bare relative
specifier to the file it reaches. It also reads the target's Node version. Like every model, it only reads and
returns edits for `commitChanges()`.

## Why a concept, and why this name

check-models has four model kinds. This isn't a `framework` or a `library`: there is no npm package or
`node:` module whose API it describes. `require`, `module.exports` and `import` are the language and its
runtime's loader, which every library and framework model sits on. So it is a `concept` model
(`codemod-models-check.json`: `"kind": "concept"`), like `taint-1` and `security-facts-1`. Concept models may
not import framework models, and this one imports no models at all.

It is `packages/js-modules/1` (`@codemod-models/js-modules-1`): "js-modules" names the subject without
picking a side (a `commonjs` or `esm` model would be half of it), and `1` is the model's own major, since a
concept has no upstream version. Its migration is [`js-modules-cjs-to-esm`](../cjs-to-esm) and its report is
[`js-modules-1-esm-blockers`](../1-esm-blockers).

### Why the Node version check is here

`nodeTargetBelow` (package.json `engines.node`, `.nvmrc`, GitHub action runtimes, Serverless runtimes and CI
YAML) used to live in `request-2-to-fetch`. It is runtime knowledge, not request's, and the module system is
the runtime knowledge every migration needs first: whether `import.meta.dirname` exists (Node 20.11),
whether `require()` of ESM works (22.12), whether JSON imports need `with` (they do from 22). The other
candidate, `node-24`, is a `library` model of Node 24's built-in modules (`node:**`); a version check across
every Node major isn't that module's API and would have a versioned model judging other versions. So it
moved here, as `admitsNodeBelow`/`nodeTargetBelow`, with `admitsOldNode`/`oldNodeTarget` kept as their
"below 18" forms for `request-2-to-fetch` and `node-fetch-to-fetch`.

## Facts

```ts
import { findRequires, findExportAssignments, findFileMetaUses, moduleKindOf, findHazards } from "@codemod-models/js-modules-1";
```

| Helper | Returns |
| --- | --- |
| `moduleKindOf(root, path?)` | `{ kind: "esm" \| "commonjs", source, packageJson, type, syntax: { esm, commonjs } }`. `source` is `extension` (`.mjs`, `.cjs`, `.mts`, `.cts`), `package-type` (nearest package.json `"type"`), `syntax-detection` (no `"type"`, ESM syntax only) or `default` |
| `packageScopeOf(path)` | the nearest package.json and its `"type"` |
| `syntaxOf(root)`, `hasEsmSyntax(root)` | which module syntaxes the file has |
| `findRequires(root)` | every `require()`: `specifier` (null when dynamic), `static`, `specifierKind` (`relative`, `builtin`, `package`, `absolute`, `url`, `imports`), `extension`, `json`, `form` (`side-effect`, `binding`, `destructured`, `member`, `expression`), `binding`, `names` (plain destructuring), `topLevel`, `inFunction`, `late` (after a top-level side effect), `shadowed`, `comments` |
| `findRequireMembers(root)` | `require.resolve`, `require.cache`, `require.main`, `require.extensions` |
| `findExportAssignments(root)` | every write to `module.exports`/`exports`: `form` (`default`, `named`, `computed`, `define`), `name`, `via`, `value`, `operator`, `topLevel`, `reassigned`, `bindable` |
| `findCommonJsReferences(root)` | every `require`, `module`, `exports` reference with its role (`require-call`, `module-exports`, `exports-read`...) and whether it's shadowed |
| `findFileMetaUses(root)` | `__dirname`, `__filename`, `import.meta.url`/`dirname`/`filename`/`resolve`: `access` (`read`, `write`, `declare`, `other`), `shadowed` |
| `findImports(root)`, `findEsmExports(root)` | static, side-effect, dynamic imports and re-exports (specifier, default, namespace, named, type-only, attributes); export statements and their names |
| `resolveRequire(from, specifier)` | where `require` loads a relative specifier: exact, `.js`/`.json`/`.node`, a directory's `main`, its `index.*` |
| `resolveImport(from, specifier)`, `esmSpecifier(from, specifier)` | where ESM loads it (the exact file only), and the specifier ESM needs to load what `require` loads (`./lib` to `./lib/index.js`) |
| `findHazards(root)` | what stands between the file and ESM, each with its line: `mixed-syntax`, `dynamic-require`, `conditional-require`, `nested-require`, `late-require`, `json-require`, `require-cache`/`main`/`extensions`/`resolve`, `require-value`, `module-member`, `module-value`, `computed-export`, `export-reassigned`, `default-and-named`, `nested-export`, `exports-read`, `defined-export`, `dirname-write`, `top-level-this`, `sloppy-this`, `top-level-return`, `top-level-arguments`, `with-statement`, `delete-identifier` |
| `findCycles(paths)`, `localDependencies(root, path)` | import cycles among files (relative requires, imports and re-exports, resolved like `require`) |
| `isShadowed(identifier)`, `declarationsOf(node, name)` | whether a free-variable name is a local binding where it's used |
| `admitsNodeBelow(range, below)`, `nodeTargetBelow(path, below, { serverless })` | whether a version range admits a Node below a major or `[major, minor, patch]`; the first evidence (`{ source }`) from the file's directory up |

## Edits

Each returns an `Edit` (or null when the piece has no ESM form) for `commitChanges()`; the `*Text` forms
return the text, for callers that combine several pieces into one statement.

```js
// requireToImport(call), importText(call)
require("./side.js");                      // import "./side.js";
const fs = require("fs");                  // import fs from "fs";
const { readFileSync: read } = require("fs");
// import __cjsModule from "fs";            (style "default", the default: works for every CommonJS module)
// const { readFileSync: read } = __cjsModule;
// import { readFileSync as read } from "fs";   (style "named")
const data = require("./data.json");       // import data from "./data.json" with { type: "json" };

// exportToEsm(assignment, { local }), exportText
module.exports = function self() {};       // export default (function self() {});
exports.answer = 42;                       // export const answer = 42;
exports.status = status;                   // const __cjsExport = status; export { __cjsExport as status };   (with local)

// fileMetaShim({ dirname, filename, names }), importMetaFor(use)
path.join(__dirname, "x");                 // path.join(import.meta.dirname, "x");          (Node 20.11+)
// import { dirname as d } from "node:path";
// import { fileURLToPath as f } from "node:url";
// const __dirname = d(f(import.meta.url));                                                 (older Node)

// addExtension(stringNode, from?), withSpecifier(stringNode, specifier)
import x from "./x";                       // import x from "./x.js";
import lib from "./lib";                   // import lib from "./lib/index.js";
```

`nameAllocator(root)` hands out fresh names (`__cjsModule`, `__cjsModule2`) across several edits of one file.

`removeLoad(load, keep?)` drops a comment-free, top-level default-only import or single untyped `const`
require binding. The caller proves the binding and module load can be dropped. Pass `"empty-statement"` to
retain a statement boundary or `"module-marker"` to replace an import with `export {};`.

## Tests

```bash
npm test        # tests/*.test.ts through the real engine (quickjs)
npm run typecheck
```
