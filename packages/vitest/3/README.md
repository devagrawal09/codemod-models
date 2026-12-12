# @codemod-models/vitest-3

Vitest 3 for jssg codemods: test files and their suites, tests and hooks with every modifier
(`.only`, `.skip`, `.todo`, `.each`, `.for`, `.concurrent`, `.skipIf`...), `expect` assertions and
snapshot matchers, every use of `vi` (mock functions, spies, module mocks and their factories,
`vi.hoisted`, timers), imports from `vitest`, the project's `vitest.config` / `vite.config` `test`
block and its globals mode, and edits that write Vitest: imports, `vi.mock` calls, fake-timer options
and config files.

Each file's project is the nearest package.json declaring `vitest`, else the nearest directory with a
`vitest.config.*`. The factory checks that the package declares 3 (lockfile first, else the range's
lowest version) and throws otherwise, naming the file and the declared range.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { vitest } from "@codemod-models/vitest-3";

// Every focused test, per file.
export default async function main() {
  return step("focused", forEachFile({ include: "**/*.test.ts" }, (file) => {
    const vt = vitest();
    const focused = vt.findFocused(parse(file).root());
    return focused.length ? { file: file.path, titles: focused.map((t) => t.title) } : undefined;
  }));
}
```

## API

`vitest({ checkVersion?, globals? })` returns the helpers below. Call it inside a step. Helpers that
take `node` work on the project of that node's file (a path string works too). `globals` overrides
what the config says about `test.globals`: a migration writing Vitest before the config exists
passes it. JavaScript is read as TSX.

A name is Vitest's when it is imported from `vitest` (aliases followed) or, with globals on, when
nothing in the file declares it. A parameter or local that shadows `it` or `vi` isn't Vitest's.

### Records

- **`TestCall`**: `{ kind, node, api, apiNode, modifiers, calleeNode, focused, skipped, todo, each, concurrent, tableNodes, titleNode, title, fn, optionsNode, parent, index }`. `kind` is `suite`, `test` or `hook`; `parent` is the index of the innermost suite it is in; `tableNodes` hold the arguments of `.each(...)`, `.for(...)`, `.skipIf(...)`, `.runIf(...)`.
- **`Assertion`**: `{ node, expectNode, variant, subject, matcher, matcherNode, args, negated, promise, snapshot, owner }`. `variant` is `soft` or `poll`; `promise` is `resolves` or `rejects`; `owner` is the index of the test or hook it runs in.
- **`ExpectCall`**: `expect.assertions(n)`, `expect.any(...)`, `expect.extend(...)`.
- **`ViUse`**: `{ node, member, method, call, args, category }`. `category` is `mock-function`, `module`, `timers`, `globals` or `other`.
- **`ModuleMock`**: `{ node, method, module, moduleNode, factory, importOriginal, optionsNode, topLevel, returned, exports, captures }`. `exports` are the factory's returned object's entries (null with spreads, shorthands or computed keys), each with its literal value; `captures` are identifiers the factory reads that are declared outside it.
- **`Hoisted`**: `const x = vi.hoisted(...)`. **`TimerCall`**: `{ node, method, optionsNode, options }`.
- **`VitestConfig`**: `{ file, kind, configNode, testNode, options, globals, unreadable }`. Reads `export default {...}`, `defineConfig({...})`, `defineConfig(() => ({...}))`, `mergeConfig(a, {...})`, a named const and `module.exports`.
- **`Project`**: `{ dir, manifest, version, configFile }`. **`Import`**, **`OpaqueBinding`**.

### Read

| Helper | Returns |
| --- | --- |
| `findProjects()`, `projectOf(node)` | packages on Vitest 3; the project of a file |
| `configOf(node)`, `readConfig(file)`, `configFileIn(dir)` | the config Vitest loads, read |
| `globalsEnabled(node)`, `isTestFile(path)` | globals mode; Vitest's default `include` |
| `findImports(node)`, `findOpaqueBindings(node)`, `exportOf(identifier)` | `vitest` bindings |
| `findTestCalls(node)`, `findSuites`, `findTests`, `findHooks`, `findFocused`, `findSkipped` | suites, tests and hooks |
| `findAssertions(node)`, `findExpectCalls(node)` | `expect` matchers (including test-context `expect`) and calls on imported/global `expect` itself |
| `findAssertCalls(node)` | calls to Vitest's `assert` and its methods |
| `findViUses(node)`, `findModuleMocks(node)`, `findHoisted(node)`, `findTimerCalls(node)` | `vi` |

### Edits

Each returns changes for `commitChanges()`, or text to put in one.

```ts
vt.ensureImports(root, ["vi", "expect"]);   // { into: statement } adds them to that import statement instead
// import { test } from "vitest";      ->  import { vi, expect, test } from "vitest";
// (no vitest import)                  ->  import { vi, expect } from "vitest";  before the first statement

vt.ensureImports(root, ["describe", { name: "beforeAll", as: "before" }]);   // import { describe, beforeAll as before } from "vitest";
vt.importText(["vi", { name: "afterAll", as: "after" }]);   // the statement as text, for a migration that places it itself

vt.mockCallText("./db", "() => ({ read: vi.fn() })");   // vi.mock("./db", () => ({ read: vi.fn() }))
vt.fakeTimersOptionsText({ shouldAdvanceTime: "true", loopLimit: "500" });   // { shouldAdvanceTime: true, loopLimit: 500 }

vt.createConfig(".", { globals: true, environment: "node" });
// vitest.config.mjs:
// import { defineConfig } from "vitest/config";
//
// export default defineConfig({ "test": { "globals": true, "environment": "node" } });  (as indented JSON)

vt.setTestOption(vt.configOf(root)!, "globals", "true");
// export default { plugins: [] };   ->  export default { plugins: [], test: { globals: true } };
```

`fakeTimersOptionsText` throws on option names Vitest 3 doesn't have (`legacyFakeTimers`,
`advanceTimers`, `timerLimit`), and `ensureImports` on names `vitest` doesn't export.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```
