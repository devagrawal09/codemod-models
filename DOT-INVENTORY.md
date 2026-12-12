# Dot's codemods against codemod-models

ChatGPT Dot wrote 17 standalone jssg codemods across `~/codemod/work/dot-codemods/batch-1..7`. A later
batch often repeats an earlier codemod with fixes, so the table lists each codemod once, at its
latest batch. There are no Python codemods in those folders: the only AWS one is the JavaScript SDK's
v2 to v3.

**Headline:** of the 17, 4 already had both models and a migration here, and 2 had one side's model.
This branch rebuilds those 2 model-first: `react-router-5` with `react-router-5-to-6`, and `next-14`
with `next-14-to-15`. The other 11 have no model on either side. Most of the remaining value is in
test runners: a `vitest-3` model unlocks 2 of Dot's codemods (Jest and Mocha) and every later move
to Vitest.

## Inventory

"Models here" means models that existed before this branch, and **(new)** marks the ones it added.
Models the security work added (`aws-sdk-*`, `node-fetch-*`, `web-platform-1`, `node-24`,
`ecmascript-2025`) only know the calls that reach a security sink: no edit helpers, and none of the
API surface a migration needs.

| Dot codemod (latest batch) | Libraries and majors | Models here | Migration here | Missing |
| --- | --- | --- | --- | --- |
| `react-router-5-to-6` (7) | react-router(-dom) 5 to 6 | `react-router-6`, **`react-router-5` (new)** | **`react-router-5-to-6` (new)** | v6 nesting with `<Outlet>`, `useRouteMatch`, `withRouter`, `Prompt` (both Dot and this branch leave these as TODOs) |
| `next14-to-15-async-request` (6) | next 14 to 15 | `next-15`, `next-16`, **`next-14` (new)** | **`next-14-to-15` (new)** | 25 of Dot's 32 fixtures match exactly; open: request values handed to helpers, `require()`, shadowing without a TODO, pages called locally (see `packages/next/14-to-15/GAPS.md`) |
| `react-18-to-19` (5) | react, react-dom 18 to 19 | `react-18`, `react-19` | `react-18-to-19` | Dot specs: 3 exact, 18 different, 5 expected failures; [fixture gaps](packages/react/18-to-19/GAPS.md) |
| `express-4-to-5` (5) | express 4 to 5 | `express-4`, `express-5` | `express-4-to-5` | Dot specs: 1 exact, 19 different; [fixture gaps](packages/express/4-to-5/GAPS.md) |
| `vue2-to-3` (6) | vue 2 to 3 (filters, `$listeners`, `model`, `Vue.extend`) | `vue-2`, `vue-3` | `vue-2-to-3` | Dot specs: 5 exact, 21 different, plus combined workflow replay; [fixture gaps](packages/vue/2-to-3/GAPS.md) |
| `aws-sdk-v2-to-v3` (5) | aws-sdk 2 to @aws-sdk/client-s3, client-dynamodb, lib-dynamodb 3 | `aws-sdk-2` (KMS only), `aws-sdk-client-s3-3`, `aws-sdk-client-dynamodb-3`, `aws-sdk-lib-dynamodb-3` (write and delete commands only) | none | the v2 clients and `.promise()` calls, v3 client and command construction, `aws-sdk-2-to-3` |
| `jest-to-vitest` (7) | jest 29 to vitest 3 (mocks, timers, snapshots, config) | **`jest-29` (new)**, **`vitest-3` (new)** | **`jest-29-to-vitest-3` (new)** | all 14 transform and 8 workflow fixtures match; it also swaps Jest for Vitest in package.json, which Dot didn't |
| `mocha-chai-to-vitest` (6) | mocha 10, chai 4, sinon 19 to vitest 3 | **`mocha-10` (new)**, **`chai-4` (new)**, **`sinon-19` (new)**, **`vitest-3` (new)** | **`mocha-10-to-vitest-3` (new)** | all 16 transform and 4 workflow fixtures match; it also swaps Mocha, Chai and Sinon for Vitest in package.json (with `include` from Mocha's spec), which Dot didn't (see `packages/mocha/10-to-vitest-3/GAPS.md`) |
| `enzyme-to-react-testing-library` (5) | enzyme 3 to @testing-library/react 16 | `react-18` (components only), **`enzyme-3` (new)**, **`testing-library-react-16` (new)**, `jest-29` (test discovery; reads JSX in `.js` now) | **`enzyme-3-to-testing-library-react-16` (new)**, reports **`enzyme-3-implementation-details` (new)**, **`testing-library-react-16-query-priority` (new)** | 13 of 14 fixtures match; `commented-and-shadowed` differs on purpose (a shadowed name is another binding, so test two moves); it also strips Enzyme setup files and swaps Enzyme for Testing Library in package.json where nothing was left and React is 18+, which Dot didn't (see `packages/enzyme/3-to-testing-library-react-16/GAPS.md`); role and text queries, `screen` and user-event (the model writes them, Dot's rules don't use them) |
| `styled-components-5-to-6` (7) | styled-components 5 to 6 | none | none | `styled-components-5`, `-6`, migration |
| `eslintrc-to-flat-config` (5) | eslint 8 `.eslintrc*` to eslint 9 `eslint.config.js` | **`eslint-8` (new)**, **`eslint-9` (new)** | **`eslint-8-to-9` (new)**, reports **`eslint-8-flat-blockers` (new)**, **`eslint-9-redundant-rules` (new)** | all 8 transform and 3 workflow fixtures match; it also moves package.json to ESLint 9 when nothing was left and the plugins take 9, which Dot didn't; native flat config without FlatCompat is open (see `packages/eslint/8-to-9/GAPS.md`) |
| `request-to-native-fetch` (5) | request 2 to fetch | **`request-2` (new)**, `web-platform-1` (**fetch reads and writes (new)**) | **`request-2-to-fetch` (new)**, report **`request-2-inventory` (new)** | all 19 transform and 12 target fixtures match; `qs` and `timeout` moves (the models can read and write them, Dot flags them) |
| `node-fetch-to-native-fetch` (5) | node-fetch 2/3 to fetch | `node-fetch-2`, `node-fetch-3` (**reads (new)**), `web-platform-1` (**fetch writes (new)**) | **`node-fetch-to-fetch` (new)** | all 14 transform and 5 target fixtures match; `timeout` and `buffer()` rewrites (Dot flags them) |
| `moment-to-date-fns` (5) | Moment 2 to date-fns 3 | **`moment-2` (new)**, **`date-fns-3` (new)** | **`moment-2-to-date-fns-3` (new)**, reports **`moment-2-inventory` (new)**, **`date-fns-3-format-inventory` (new)** | All 13 Dot fixtures are idempotent against checked expectations; only allowlisted formats move, other calls are flagged ([per-fixture gaps](packages/moment/2-to-date-fns-3/GAPS.md)) |
| `lodash-to-native` (5) | lodash 4 to native ES | **`lodash-4` (new)**, `js-modules-1` (load removal) | **`lodash-to-native` (new)**, report **`lodash-4-inventory` (new)** | All 13 fixtures, including typed cases, match and are idempotent; unsupported calls and the dependency stay in place ([gaps](packages/lodash/to-native/GAPS.md)) |
| `commonjs-to-esm` (5) | CommonJS to ES modules (Node) | **`js-modules-1` (new)** (a concept model: module kinds, requires, exports, `__dirname`, specifier resolution, hazards, the Node target), `node-24`, `ecmascript-2025` (sinks only) | **`js-modules-cjs-to-esm` (new)**, report **`js-modules-1-esm-blockers` (new)** | all 22 transform, 9 caller audit and 1 workflow fixtures match; it also moves `__filename` and class `this`, and sets `"type": "module"` where every `.js` file moved, which Dot didn't; extensionless and JSON requires stay off to match Dot (see `packages/js-modules/cjs-to-esm/GAPS.md`) |
| `node-url-parse-to-whatwg` (5) | node:url `parse` to WHATWG `URL` | `node-24` (legacy `url.parse` reads), `web-platform-1` (WHATWG URL writes) | **`node-url-parse-to-whatwg` (new)**, report **`node-24-legacy-url-report` (new)** | All 14 fixtures match and are idempotent; unsupported shapes stay legacy and are flagged ([gaps](packages/node/url-parse-to-whatwg/GAPS.md)) |

## Ranked: what to build next

Value is how many codemods a new model unlocks: Dot's, and the obvious ones after them. Effort is how
much of either side exists already.

| Rank | Build | Unlocks | Effort | Why |
| --- | --- | --- | --- | --- |
| done | `react-router-5` + `react-router-5-to-6` | RR 5 to 6, plus RR 5 reports (dead routes) | low: `react-router-6` existed | one side existed, and RR 5 apps are still common |
| done | `next-14` + `next-14-to-15` | Next 14 to 15, Next 14 reports, and later 14 to 16 | low: a copy of `next-15` | `next-15` already had `awaitRequestApis` |
| done | `vitest-3` + `jest-29` + `jest-29-to-vitest-3` | jest-to-vitest, and the target side of mocha-chai-to-vitest | medium | reuse: `jest-29-focused-tests`, `vitest-3-snapshot-only-tests` |
| done | `mocha-10` + `chai-4` + `sinon-19` + `mocha-10-to-vitest-3` | mocha-chai-to-vitest | medium | reuse: `sinon-19-unrestored-stubs`, `mocha-10-overspecified-done` |
| done | fetch on `web-platform-1` + `request-2` + `request-2-to-fetch`, `node-fetch-to-fetch` | request-to-fetch, node-fetch-to-fetch, later axios-to-fetch | medium | reuse: `request-2-inventory` |
| done | `enzyme-3` + `testing-library-react-16` + `enzyme-3-to-testing-library-react-16` (reuses `jest-29`) | enzyme-to-RTL | high | reuse: `enzyme-3-implementation-details`, `testing-library-react-16-query-priority` |
| done | `js-modules-1` (concept) + `js-modules-cjs-to-esm` | commonjs-to-esm; the Node-version check for both fetch migrations | medium | reuse: `js-modules-1-esm-blockers` |
| done | `eslint-8` + `eslint-9` + `eslint-8-to-9` | eslintrc-to-flat-config | medium | reuse: `eslint-8-flat-blockers`, `eslint-9-redundant-rules` |
| done | `lodash-4` + `lodash-to-native` | Lodash 4 to native ES; load removal via `js-modules-1` | low to medium | reuse: `lodash-4-inventory` |
| done | `moment-2` + `date-fns-3` + `moment-2-to-date-fns-3` | safe Moment formats to date-fns | low to medium | reuse: `moment-2-inventory`, `date-fns-3-format-inventory` |
| done | `node-url-parse-to-whatwg` on `web-platform-1` URL + `node-24` | legacy Node URL to WHATWG URL | low | reuse: `node-24-legacy-url-report` |
| elsewhere | `aws-sdk-2` (full), `styled-components-5` / `-6` | aws-sdk v2 to v3, styled-components 5 to 6 | - | Dot is building these models |
| done | Dot specs for React 18 to 19, Express 4 to 5, Vue 2 to 3 | fixture coverage of existing migrations | low | output differences and expected failures pinned and documented; no production changes |
