# @codemod-models/mocha-10

Mocha 10 for jssg codemods: test files and their suites, tests and hooks (`describe`/`context`,
`it`/`specify`, `before`/`after`/`beforeEach`/`afterEach`, and the TDD and QUnit names), focus and
skip markers (`.only`, `.skip`, `xit`, `xdescribe`, `xcontext`, `xspecify`, pending tests), what a
callback does that only Mocha gives meaning to (`this.timeout()`, `this.skip()`, the `done`
parameter, `async` callbacks and returned values), where each name comes from (injected global,
`import { it } from "mocha"`, `const { it } = require("mocha")`, `require("mocha").it`), and the
project's config: `.mocharc.{js,cjs,yaml,yml,jsonc,json}` or package.json `"mocha"`, with `ui` and
`spec`.

Each file's project is the nearest directory at or above it whose package.json declares `mocha` (or
has a `"mocha"` key), or that holds a `.mocharc.*`. The factory checks that the package declares 10
(lockfile first, else the range's lowest version) and throws otherwise, naming the file and the
declared range.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { mocha } from "@codemod-models/mocha-10";

// Tests that take `done` and are async: Mocha fails them ("overspecified").
export default async function main() {
  return step("done", forEachFile({ include: "test/**/*.js" }, (file) => {
    const mt = mocha();
    return mt.findDoneCallbacks(parse(file).root()).filter((c) => c.async).map((c) => ({ file: file.path, title: c.title }));
  }));
}
```

## API

`mocha({ checkVersion?, globals?, ui? })` returns the helpers below. Call it inside a step. Helpers
that take `node` work on the project of that node's file (a path string works too). `ui` overrides
the config's (`bdd` by default) and decides which globals exist; `globals: false` reads only imports
and requires. JavaScript is read as TSX.

A name is Mocha's when it is imported or required from `mocha` (aliases followed) or, with globals
on, when nothing in the file declares it and the interface injects it. A parameter or local that
shadows `it` isn't Mocha's.

### Records

- **`TestCall`**: `{ kind, node, api, apiNode, modifiers, calleeNode, phase, focused, skipped, pending, args, titleNode, title, fn, fnRef, usesFunction, context, doneNode, params, async, returned, parent, index }`. `phase` is when a hook runs (`beforeAll` for `before` and `suiteSetup`...); `context` lists `this` uses bound to the Mocha context (arrows inside the callback included, nested functions not), each with its member (`timeout`, `skip`); `doneNode` is the callback's first parameter; `returned` are the values its own body returns; `fnRef` is a callback passed by reference.
- **`ApiUse`**: `{ node, api, call }`: every reference to a Mocha export, with the call it names (null for `const t = it`, `it.retries(2)`).
- **`Import`**: `{ name, local, kind, specifierNode, localNode, statementNode, typeOnly }`; `kind` is `import` or `require`. **`OpaqueBinding`**: namespace, default and side-effect imports, other `require("mocha")` uses, `import("mocha")`.
- **`MochaConfig`**: `{ file, format, objectNode, options, values, unreadable }`. `format` is `js`, `yaml`, `json` (JSONC too) or `package.json`.
- **`Project`**: `{ dir, manifest, version, configFiles, packageJsonConfig }`. **`Spec`**: `{ spec, extension, recursive, fromConfig }`.

### Read

| Helper | Returns |
| --- | --- |
| `findProjects()`, `projectOf(node)` | packages on Mocha 10; the project of a file |
| `configOf(node)`, `readConfig(file)`, `configFilesIn(dir)` | the config Mocha loads, read |
| `uiOf(node)`, `globalsEnabled(node)`, `specOf(node)`, `isTestFile(path)` | interface, globals, spec files |
| `findImports(node)`, `findOpaqueBindings(node)`, `exportOf(identifier)`, `findApiUses(node)` | `mocha` bindings and references |
| `findTestCalls(node)`, `findSuites`, `findTests`, `findHooks`, `findFocused`, `findSkipped` | suites, tests and hooks |
| `findDoneCallbacks(node)`, `findContextUses(node)` | callbacks taking `done`, or using `this` |

### Edits

```ts
mt.ensureImports(root, ["describe", "before"]);
// import { it } from "mocha";   ->  import { it, describe, before } from "mocha";

mt.findFocused(root).flatMap(mt.unfocus);
// it.only("a", f)  ->  it("a", f)

mt.findSkipped(root).flatMap(mt.unskip);
// xit("a", f)  ->  it("a", f)        context.skip("s", f)  ->  context("s", f)      (pending tests stay)
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```
