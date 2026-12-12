# @codemod-models/mocha-10-to-vitest-3

Moves Mocha 10 test files to Vitest 3, together with the Chai 4 `expect` assertions and Sinon 19
stubs in them. It reads with [`@codemod-models/mocha-10`](../10), [`@codemod-models/chai-4`](../../chai/4)
and [`@codemod-models/sinon-19`](../../sinon/19), writes with [`@codemod-models/vitest-3`](../../vitest/3),
and rebuilds Dot's standalone `mocha-chai-to-vitest` codemod (batch 6): its 16 transform fixtures
and 4 workflow fixtures are this package's specs, each run twice.

It is named after Mocha alone because Mocha is the runner it moves off: Chai and Sinon ride along
inside Mocha test files, and a project on Jest with Chai is left alone (as Dot's is). The package
reads all three, checks each library's major for the files that use it, and swaps all three out of
package.json.

```bash
codemod workflow run -w packages/mocha/10-to-vitest-3/workflow.ts -t /path/to/project
```

What moves, and what gets a `// TODO(mocha-to-vitest): <why>` line on top instead (the file is
otherwise left as it was, and listed in the run's `leftForYou`):

| Area | Moved | Left for you |
| --- | --- | --- |
| Mocha | `describe`/`context`, `it`/`specify` (and `.skip`), `before`/`after`/`beforeEach`/`afterEach` from globals (when package.json says Mocha, or the file imports a legacy library), `import { ... } from "mocha"` or `require("mocha")`; `context` becomes `describe as context`, `before` becomes `beforeAll as before` | `.only`, `xit`/`xdescribe`, TDD names, `done` callbacks, the Mocha context (`this.timeout()`), hook titles, callbacks passed by reference, two `after`/`afterEach` hooks in one scope (ordering differs), hooks registered inside other calls |
| Chai | Named `expect` (aliases kept): `equal` (literals with `toBe`, the rest with `===` so `-0` and `NaN` keep their meaning), `deep.equal`/`eql` on object and array literals, `lengthOf`, `include` of a string in a string, `match`, `throw`, numeric comparisons of number literals, `true`/`false`/`null`/`undefined`/`ok`/`exist` | `assert`, `should`, the module (`chai.expect`), plugins, chained assertions (`.and`), messages, comments in an assertion, any other matcher |
| Sinon | A local `const` stub, `sinon.stub()` or named `stub()`: anonymous to `vi.fn()`, `stub(obj, "m")` to `vi.spyOn(obj, "m").mockImplementation(() => undefined)`, one `.returns(x)` or `.resolves(x)`, direct calls, `.restore()` on a method stub | spies, fakes, sandboxes, `sinon.restore()`, call history (`.calledOnce`), `sinon.assert`, `let` or `var` stubs, stubs passed around |
| CommonJS | Legacy requires removed; other `require()` calls keep working through `createRequire(import.meta.url)` | `.cjs`/`.cts` tests (rename first), `module`, `exports`, `__dirname`, `__filename`, `require` not called |
| package.json | For each package declaring Mocha 10 where nothing was left: removes `mocha` (and `chai`, `sinon` when no file there still imports them) with their `@types/*`; adds `vitest ^3.2.4`; `mocha` in scripts becomes `vitest run` (`--recursive` dropped); a `vitest.config.mjs` with `include` from Mocha's spec when the tests aren't `*.test.*`/`*.spec.*`, and `testTimeout` from `.mocharc` `timeout`; the `.mocharc` is then removed | `.mocharc` options Vitest has no match for (`require`, `reporter`, root hooks), package.json `"mocha"`, mocha CLI options in the test script, an existing Vite/Vitest config that needs `include` |

A project declaring another Mocha major (or a file using Chai or Sinon declared on another major) is
left alone and reported. A file in a project configured for another runner (Jest, say) that imports
Chai or Sinon gets a TODO; one that only uses unimported globals is left alone, since they may not be
Mocha's.

## Helpers

`src/index.ts` exports the steps for other workflows:

- **`migrateFile(node, { runner? })`**: `{ changes, left, migrated }` for one test file. `runner` is `mocha`, `other` or `unknown`; `runnerOf(path)` by default.
- **`expectText(assertion, local)`**: the Vitest text for one Chai `expect` assertion (from `@codemod-models/chai-4`), or why it doesn't move.
- **`runnerOf(path)`**, **`isTestPath(path)`**, **`flag(root, reason)`**, **`MARKER`**, **`VITEST_NAME`**.

```js
// before
import { expect } from 'chai';
import sinon from 'sinon';
describe('client', () => {
  before(() => connect());
  it('reads', async () => {
    const read = sinon.stub().resolves({ ok: true });
    expect(await read()).to.deep.equal({ ok: true });
  });
});

// after
import { describe, beforeAll as before, it, vi, expect } from "vitest";

describe('client', () => {
  before(() => connect());
  it('reads', async () => {
    const read = vi.fn().mockResolvedValue({ ok: true });
    expect(await read()).toStrictEqual({ ok: true });
  });
});
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

`tests/fixtures/<case>/{input,expected}.js` are Dot's transform fixtures, run as `test/<case>.js`
with no package.json (as Dot ran them); `tests/workflow-fixtures/<case>/{input,expected}/` are
Dot's workflow fixtures, run through `workflow.ts`. GAPS.md lists where this package's output
differs from Dot's.
