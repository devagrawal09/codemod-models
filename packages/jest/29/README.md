# @codemod-models/jest-29

Jest 29 for jssg codemods: test files and their suites, tests and hooks with focus and skip markers
(`.only`, `fit`, `fdescribe`, `.skip`, `xit`, `xtest`, `xdescribe`, `.todo`) and the other modifiers
(`.each`, `.concurrent`, `.failing`), `expect` assertions and snapshot matchers, every use of `jest`
(mock functions, spies, mock state, module mocks with their factories, `requireActual` and the
captures babel-jest refuses, modern and legacy fake timers, `jest.Mock` types), injected globals and
`@jest/globals` imports, and the project's config: `jest.config.*` or package.json `"jest"`.

Each file's project is the nearest directory at or above it whose package.json declares `jest` (or has
a `"jest"` key), or that holds a `jest.config.*`. The factory checks that the package declares 29
(lockfile first, else the range's lowest version) and throws otherwise, naming the file and the
declared range. A project only a config file marks has no version to check.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { jest } from "@codemod-models/jest-29";

// Module mocks whose factories babel-jest would refuse.
export default async function main() {
  return step("mocks", forEachFile({ include: "**/*.test.{js,ts}" }, (file) => {
    const jt = jest();
    return jt.findModuleMocks(parse(file).root())
      .filter((m) => m.illegalCaptures.length)
      .map((m) => ({ file: file.path, module: m.module, captures: m.illegalCaptures.map((c) => c.text()) }));
  }));
}
```

## API

`jest({ checkVersion?, globals? })` returns the helpers below. Call it inside a step. Helpers that take
`node` work on the project of that node's file (a path string works too). `globals` overrides the
config's `injectGlobals`. JavaScript is read as TSX.

A name is Jest's when it is imported from `@jest/globals` (aliases followed) or, with globals on (the
default), when nothing in the file declares it. A parameter or local that shadows `it` or `jest`
isn't Jest's.

### Records

- **`TestCall`**: `{ kind, node, api, apiNode, modifiers, calleeNode, focused, skipped, todo, each, concurrent, tableNodes, titleNode, title, fn, optionsNode, parent, index }`. `api` is the export the call starts from (`fit`, `xdescribe`, `test`); `parent` is the index of the innermost suite.
- **`Assertion`**: `{ node, expectNode, subject, matcher, matcherNode, args, negated, promise, snapshot, owner }`. **`ExpectCall`**: calls on `expect` itself.
- **`JestUse`**: `{ node, member, method, call, args, category, inType }`. `category` is `mock-function`, `mock-state`, `module`, `timers`, `misc` or `unknown`; `inType` marks `jest.Mock<T>` and friends.
- **`ModuleMock`**: `{ node, method, module, moduleNode, factory, optionsNode, virtual, topLevel, returned, exports, esModule, requireActuals, captures, illegalCaptures }`. `illegalCaptures` are the factory's outside bindings not prefixed `mock`, which babel-jest refuses to hoist.
- **`TimerCall`**: `{ node, method, optionsNode, options, entries, unknownOptions, mode, commented }`. `mode` is `modern` or `legacy` for `useFakeTimers`, from its options or the config's `fakeTimers.legacyFakeTimers` (or Jest 26's `timers: "legacy"`).
- **`JestConfig`**: `{ file, format, objectNode, options, values, standalone, comments, hasErrors, unreadable }`. `format` is `js`, `ts`, `json` or `package.json`; `values` is every option when the config is literal; `standalone` says the file holds nothing but the config (and type imports from `jest` or `ts-jest`).
- **`Project`**: `{ dir, manifest, version, configFiles, packageJsonConfig }`. **`Import`**, **`OpaqueBinding`**.

### Read

| Helper | Returns |
| --- | --- |
| `findProjects()`, `projectOf(node)` | packages on Jest 29; the project of a file |
| `configOf(node)`, `readConfig(file)`, `configFilesIn(dir)`, `exportedConfig(root)` | the config, read |
| `globalsEnabled(node)`, `isTestFile(path)` | `injectGlobals`; Jest's default `testMatch` |
| `findImports(node)`, `findOpaqueBindings(node)`, `exportOf(identifier)` | `@jest/globals` bindings |
| `findTestCalls(node)`, `findSuites`, `findTests`, `findHooks`, `findFocused`, `findSkipped` | suites, tests and hooks |
| `findAssertions(node)`, `findExpectCalls(node)` | matchers and calls on `expect` |
| `findJestUses(node)`, `findModuleMocks(node)`, `findTimerCalls(node)` | `jest` |

### Edits

```ts
jt.ensureImports(root, ["expect", "jest"]);
// import { it } from "@jest/globals";   ->  import { it, expect, jest } from "@jest/globals";

jt.findFocused(root).flatMap(jt.unfocus);
// fit("a", f)  ->  it("a", f)        describe.only("s", f)  ->  describe("s", f)

jt.findSkipped(root).flatMap(jt.unskip);
// xit("a", f)  ->  it("a", f)        test.skip.each(t)("r", f)  ->  test.each(t)("r", f)     (.todo stays)
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```
