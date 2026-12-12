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
| Globals | Named `@jest/globals` imports become `vitest` imports, `jest` becomes `vi`. A test file on Jest's injected globals gets `import { vi } from "vitest"` and relies on `globals: true` in the new config. | Aliased `jest`, type-only or unknown `@jest/globals` imports, `require("@jest/globals")`, mixed runner imports, a local `vi`, CommonJS globals (`require`, `module`, `__dirname`), `jest.Mock` types, `.cjs`/`.cts` tests |
| Mocks | `jest.fn`, `spyOn`, `mocked`, `clearAllMocks`, `restoreAllMocks` | `resetAllMocks` (different reset semantics), and any other `jest.*` |
| Module mocks | A top-level `jest.mock("./relative", factory)` whose factory returns literal exports or an empty `jest.fn()` for every name the file imports from it (`default` only with `__esModule: true`) | Factories that capture bindings or call code, `requireActual`, automocks and `__mocks__`, nested or conditional mocks, `unmock`, bare-module and virtual mocks, `require()` consumers |
| Timers | `useFakeTimers()` and the timer calls; `advanceTimers` to `shouldAdvanceTime`/`advanceTimeDelta`, `timerLimit` to `loopLimit`, `now` kept | `legacyFakeTimers`, `doNotFake`, non-literal or commented options |
| Snapshots | Matchers and `.snap` files untouched | nothing is rebaselined |
| Config | A static `jest.config.{js,cjs,mjs,ts,cts,mts}` alone in its directory becomes `vitest.config.mjs` (comments kept): environment, globals, roots/testMatch, simple ignore folders, `setupFilesAfterEnv`, timeout, clear/restore mocks, simple `snapshotFormat`, v8 coverage; basic ts-jest presets and transforms and the ESM `.js` mapper are dropped | Existing Vite/Vitest configs, several Jest configs, dynamic values, custom environments, transforms, mappers, `setupFiles`, `resetMocks`, `automock`; JSON configs and package.json `"jest"` are reported only |
| package.json | For each package declaring Jest 29 where nothing was left: removes `jest`, `ts-jest`, `babel-jest`, `@types/jest`, `@jest/globals`, `jest-environment-*`; adds `vitest ^3.2.4` (or bumps it below 3); adds `@vitest/coverage-v8` for v8 coverage and `jsdom` for a jsdom environment; `jest` in scripts becomes `vitest run` (`jest --watch` becomes `vitest`) | a package with any file left, or a `"jest"` key |

A project whose package.json declares another Jest major is left alone and reported (the model's
version check). Files outside any Jest project move only when they import `@jest/globals`.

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
