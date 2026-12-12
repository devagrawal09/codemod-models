# @codemod-models/jest-29-to-vitest-3

Moves Jest 29 test files and static `jest.config.*` files to Vitest 3. It reads with
[`@codemod-models/jest-29`](../29) and writes with [`@codemod-models/vitest-3`](../../vitest/3), and
rebuilds Dot's standalone `jest-to-vitest` codemod (batch 7): its 14 transform fixtures and 8
workflow fixtures are this package's specs, each run twice.

```bash
codemod workflow run -w packages/jest/29-to-vitest-3/workflow.ts -t /path/to/project
```

What moves, and what gets a `// TODO(jest-to-vitest): <why>` line on top instead (the file is
otherwise left as it was, and listed in the run's `leftForYou`):

| Area | Moved | Left for you |
| --- | --- | --- |
| Globals | Named `@jest/globals` imports become `vitest` imports, `jest` becomes `vi` (including in setup files and helpers). Injected `test`/`expect` use `globals: true` in the new config. | Aliased `jest`, type-only or unknown `@jest/globals` imports and re-exports, `require("@jest/globals")`, mixed runner imports, a local `vi`, CommonJS globals (`require`, `module`, `__dirname`), `jest.Mock` types, `.cjs`/`.cts` tests |
| Mocks | `jest.fn`, `spyOn`, `mocked`, `clearAllMocks` | `resetAllMocks`, `restoreAllMocks`, `.mockReset()` and `.mockRestore()` (different reset semantics), and other unsupported `jest.*` |
| Module mocks | A top-level `jest.mock("./relative", factory)` whose factory returns literal exports or an empty `jest.fn()` for every known import (`default` only with `__esModule: true`) | Factories that capture bindings or call code, `requireActual`, missing exports used by other static relative imports, automocks and root `__mocks__`, nested or conditional mocks, `unmock`, bare-module and virtual mocks, `require()` consumers |
| Tests and hooks | Globals, Jest's hook order and shared timeout | `done` callbacks and callback arity that cannot be checked |
| Timers | `useFakeTimers()` and the timer calls; `advanceTimers` to `shouldAdvanceTime`/`advanceTimeDelta`, `timerLimit` to `loopLimit`, `now` kept | Legacy timers, `doNotFake`, non-literal or commented options, fake timers with visible `nextTick`/`queueMicrotask` use |
| Snapshots | Matchers and `.snap` files stay untouched | Review unnamed mock formats in inline and external snapshots; nothing is rebaselined |
| Config | Writes `vitest.config.mjs` for static configs or packages using Jest defaults. Preserves Jest's default `__tests__` and `.test`/`.spec` discovery, or explicit `roots`/`testMatch`; also environment, globals, simple ignore folders, `setupFilesAfterEnv`, timeout, `clearMocks`, simple `snapshotFormat` and v8 coverage. Drops basic ts-jest presets and transforms and the ESM `.js` mapper. | Existing Vite/Vitest configs, several Jest configs, dynamic values, custom environments, transforms, mappers, `setupFiles`, `resetMocks`, `restoreMocks: true`, `automock`; JSON configs and package.json `"jest"` are reported only |
| package.json | For each package declaring Jest 29 where nothing was left: removes `jest`, `ts-jest`, `babel-jest`, `@types/jest`, `@jest/globals`, `jest-environment-*`; adds `vitest ^3.2.4` (or bumps it below 3), `@vitest/coverage-v8` when config/scripts use coverage, and `jsdom` for a jsdom environment. Rewrites simple `jest` scripts, including common watch, coverage and serial flags. | Packages with review files, a `"jest"` key or scripts that cannot be safely translated (including Jest-specific regex filters, `--config`, or a Node VM wrapper) |

A project whose package.json declares another Jest major is left alone and reported (the model's
version check). Files outside any Jest project move only when they import `@jest/globals`.

Check `leftForYou` before trying to run the new suite. A file-level TODO stops the dependency
swap, but other files in that project may already be converted. Project-wide preflight
findings (for example unsupported scripts, root automocks and external mock snapshots) leave
the project untouched. Review indirect fake timer uses, custom module resolution and TypeScript's
`types` settings manually.

## Helpers

`src/index.ts` exports the steps for other workflows:

- **`migrateFile(node, { runner? })`**: `{ changes, left, migrated }` for one test file. `runner` is `jest`, `other` or `unknown`; `runnerOf(path)` by default.
- **`migrateConfig(node)`**: `{ changes, left, migrated, test, to }` for one jest.config file: a delete and a create, or a TODO line.
- **`convertOptions(values)`**: Jest options to Vitest `test` options; throws the review message for what doesn't map.
- **`runnerOf(path)`**, **`isTestPath(path)`**, **`flag(root, reason)`**, **`MARKER`**.

```ts
// before
import { jest, afterEach } from "@jest/globals";
jest.useFakeTimers({ advanceTimers: true, timerLimit: 500, now: 20 });
afterEach(() => jest.useRealTimers());

// after
import { vi, afterEach } from "vitest";
vi.useFakeTimers({ shouldAdvanceTime: true, loopLimit: 500, now: 20 });
afterEach(() => vi.useRealTimers());
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

`tests/fixtures/<case>/{input,expected}.js` are Dot's transform fixtures, run as
`src/<case>.test.js`; `tests/workflow-fixtures/<case>/{input,expected}/` are Dot's workflow fixtures,
run through `workflow.ts`. GAPS.md lists where this package's output differs from Dot's.
