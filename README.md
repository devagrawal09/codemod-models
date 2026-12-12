# codemod-models

Framework models for [jssg](https://docs.codemod.com) codemods. Each model is a
plain npm package that knows one major version of one framework: it finds that
framework's routes, components, state or stores in a file, and offers edit
helpers that return changes for `commitChanges()`. Models use only public jssg
APIs, and models of different majors know nothing about each other.

These packages are meant to move to their frameworks' authors or communities
in time, so each one is self-contained and versioned on its own.

Each framework has a folder under `packages/` holding its majors and the
migrations between them: `@codemod-models/react-18` is in `packages/react/18`,
and `@codemod-models/react-18-to-19` is in `packages/react/18-to-19`.

## Models

| Package | Covers |
| --- | --- |
| [`@codemod-models/solid-1`](packages/solid/1) | Solid 1.x: state, effects, lifecycle, components, control flow, contexts, directives |
| [`@codemod-models/solid-2`](packages/solid/2) | Solid 2.0: state, effects, lifecycle, components, control flow, contexts |
| [`@codemod-models/solid-router-1`](packages/solid-router/1) | Solid Router 0.10 to 1.x (component API): routers, routes, links, navigation, params, queries |
| [`@codemod-models/solid-router-2`](packages/solid-router/2) | Solid Router 2.x (`createRouter`): routers, routes, links, navigation, params, queries |
| [`@codemod-models/react-18`](packages/react/18) | React 18: components, hooks, props, state, effects, context, prop and component edits |
| [`@codemod-models/react-19`](packages/react/19) | React 19: the same, plus `use`, actions and `<Context value>` |
| [`@codemod-models/next-14`](packages/next/14) | Next.js 14, both routers: routes, actions, handlers, synchronous request APIs, config, route moves |
| [`@codemod-models/next-15`](packages/next/15) | Next.js 15, both routers: routes, actions, handlers, request APIs, config, route moves |
| [`@codemod-models/next-16`](packages/next/16) | Next.js 16, both routers: the same, with `proxy.ts` |
| [`@codemod-models/react-router-5`](packages/react-router/5) | React Router 5: `<Switch>`, `<Route>` and `<Redirect>`, route components and their props, `useHistory`, links and the routes they render, path and route edits |
| [`@codemod-models/react-router-6`](packages/react-router/6) | React Router 6: data and declarative routes, links, params, route edits |
| [`@codemod-models/react-router-7`](packages/react-router/7) | React Router 7: framework, file, data and declarative routes, links, params, route edits |
| [`@codemod-models/remix-2`](packages/remix/2) | Remix 2: file routes, loaders, actions, links, params, route edits |
| [`@codemod-models/tanstack-router-1`](packages/tanstack-router/1) | TanStack Router 1 (React, Solid, Vue): file routes, route tree, loaders, search params, route moves |
| [`@codemod-models/tanstack-start-1`](packages/tanstack-start/1) | TanStack Start 1: server functions, middleware, server routes, config and entries |
| [`@codemod-models/tanstack-query-4`](packages/tanstack-query/4) | TanStack Query 4: queries and mutations in both call forms, clients, query keys and key edits |
| [`@codemod-models/tanstack-query-5`](packages/tanstack-query/5) | TanStack Query 5: queries, mutations, clients, query keys and key edits |
| [`@codemod-models/nuqs-1`](packages/nuqs/1) | nuqs 1: URL query state hooks, parsers, keys and key edits |
| [`@codemod-models/nuqs-2`](packages/nuqs/2) | nuqs 2: URL query state hooks, parsers, adapters, keys and key edits |
| [`@codemod-models/zustand-4`](packages/zustand/4) | Zustand 4: stores, state and actions, middlewares, selectors with equality functions, writes |
| [`@codemod-models/zustand-5`](packages/zustand/5) | Zustand 5: stores, state and actions, middlewares, selectors with `useShallow`, writes |
| [`@codemod-models/drizzle-0`](packages/drizzle/0) | Drizzle ORM 0.x (tested on 0.45): tables, columns, enums, `relations()`, clients, relational and builder queries, validators, table edits |
| [`@codemod-models/drizzle-1`](packages/drizzle/1) | Drizzle ORM 1.x and its prereleases: the same, with `defineRelations`, object filters and casing tables |
| [`@codemod-models/hono-3`](packages/hono/3) | Hono 3: apps, routes, middleware, the route table across mounts, handlers and context, responses, adapters |
| [`@codemod-models/hono-4`](packages/hono/4) | Hono 4: the same, plus RPC clients, streaming, cookie and dev helpers |
| [`@codemod-models/zod-3`](packages/zod/3) | Zod 3: schemas, object shapes, refinements, custom error messages, ZodError handling, inferred types |
| [`@codemod-models/zod-4`](packages/zod/4) | Zod 4 (`zod`, `zod/mini`, `zod/v4`): schemas, shapes, refinements, errors and z.config, inferred types; root imports and deprecated-API rewrites |
| [`@codemod-models/vue-2`](packages/vue/2) | Vue 2 (2.6 and 2.7): single-file components (template and script), the Options and Composition APIs, the global API and root instances, directives, filters, slots, v-model and `.sync`, edits back to `.vue` files |
| [`@codemod-models/vue-3`](packages/vue/3) | Vue 3: the same, with `createApp` apps, `emits`, multiple v-models and the `<script setup>` macros |
| [`@codemod-models/vue-router-3`](packages/vue-router/3) | Vue Router 3: routers, route records across files, guards and hooks, router calls, `$route` reads, `<router-link>` and `<router-view>` |
| [`@codemod-models/vue-router-4`](packages/vue-router/4) | Vue Router 4: the same, with histories and the composables, plus router, link and view edits |
| [`@codemod-models/vuex-3`](packages/vuex/3) | Vuex 3: stores and modules across files, `$store` uses in scripts and templates, map helpers, dynamic modules |
| [`@codemod-models/vuex-4`](packages/vuex/4) | Vuex 4: the same, with `createStore`, `useStore`, injection keys and the `$store` type |
| [`@codemod-models/express-4`](packages/express/4) | Express 4: apps and routers across files, routes, middleware, mounts, the route table, path syntax and its exact RegExp, handlers and what they do with `req` and `res`, settings, servers, route edits |
| [`@codemod-models/express-5`](packages/express/5) | Express 5: the same, with path-to-regexp 8 paths (`{*splat}`, `{/:id}`) and `formatPath` |
| [`@codemod-models/better-auth-1`](packages/better-auth/1) | Better Auth 1.x: instances, clients, plugins, API and client calls, hooks, endpoints, roles, plugin import moves |
| [`@codemod-models/orpc-1`](packages/orpc/1) | oRPC 1.x: procedures, routers, middleware, contracts, clients and client calls (server to client links), handlers, links, plugins, errors, route and call-path edits |
| [`@codemod-models/orpc-2`](packages/orpc/2) (tested on 2.0.0-beta.54) | oRPC 2: the same, with `openapi()` meta and stacked input and output schemas |
| [`@codemod-models/axum-0.7`](packages/axum/0.7) | Axum 0.7 (Rust): routers, paths and the route table across `nest` and `merge`, handlers and extractors, the crate's own extractors, state, middleware and layers, `axum::serve`, WebSockets, route edits |
| [`@codemod-models/axum-0.8`](packages/axum/0.8) | Axum 0.8 (Rust): the same, with `{param}` paths, optional extractors, `tap_io` and `method_not_allowed_fallback` |
| [`@codemod-models/pydantic-1`](packages/pydantic/1) | Pydantic 1 (Python, also `pydantic.v1` on 2.x): models and fields, Field options, validators, Config, model method calls, settings, constrained types, `create_model`, manifest versions |
| [`@codemod-models/pydantic-2`](packages/pydantic/2) | Pydantic 2 (Python, with `pydantic_core` and `pydantic_settings`): the same, with `model_config`, field and model validators, serializers, `RootModel`, `TypeAdapter`; rewrites of the deprecated 1.x-style APIs |
| [`@codemod-models/sqlalchemy-1`](packages/sqlalchemy/1) | SQLAlchemy 1.x (Python, written against 1.4): declarative classes, columns and relationships, Core tables and statements, engines and sessions, `session.query()` chains, executions, loader options, events |
| [`@codemod-models/sqlalchemy-2`](packages/sqlalchemy/2) | SQLAlchemy 2.x (Python): the same in 2.0 style, with `Mapped[...]` and `mapped_column`, `select()`; typed-class and `select()` edits |
| [`@codemod-models/docker-1`](packages/docker/1) | Dockerfiles: stages and instructions, `COPY` flags, `CMD`, `ENTRYPOINT` and `ENV`, edits that rebuild the file; no framework knowledge |
| [`@codemod-models/vitest-3`](packages/vitest/3) | Vitest 3: suites, tests and hooks with their modifiers, `vi` mocks, spies, module mocks, hoisting and timers, assertions and snapshots, the `test` config and globals; import, `vi.mock`, timer and config edits |
| [`@codemod-models/jest-29`](packages/jest/29) | Jest 29: suites, tests and hooks with focus and skip markers, globals and `@jest/globals`, `jest` mocks, spies, module mocks with factories and `requireActual`, modern and legacy timers, assertions and snapshots, `jest.config` and package.json `"jest"`; focus and import edits |
| [`@codemod-models/mocha-10`](packages/mocha/10) | Mocha 10: BDD, TDD and QUnit suites, tests and hooks with `.only`/`.skip`/`xit` and pending tests, globals vs `mocha` imports vs CommonJS requires, the Mocha context (`this.timeout()`) and `done` callbacks, `.mocharc.*` and package.json `"mocha"` with `ui` and `spec`; focus, skip and import edits |
| [`@codemod-models/chai-4`](packages/chai/4) | Chai 4: `expect`, `assert` and `should` bindings and aliases (imports, requires, module members, `chai/register-*`), assertion chains parsed into chains, flags and assertions, assert calls, `chai.use` plugins and their modules; import edits |
| [`@codemod-models/sinon-19`](packages/sinon/19) | Sinon 19: stubs, spies, fakes, mocks and replacements from `sinon`, named exports or sandboxes, chained behaviors (`.returns`, `.resolves`), later uses (calls, call history, `sinon.assert`), restores and which doubles they restore; import edits |
| [`@codemod-models/web-platform-1`](packages/web-platform/1) | The shared web platform: `fetch` calls and response reads, fetch call builders, WHATWG `URL` construction and property/query reads; security facts for fetch, URL and Web Crypto |
| [`@codemod-models/node-24`](packages/node/24) | Node 24 built-ins: security facts and legacy `url.parse` bindings, calls and result reads |
| [`@codemod-models/request-2`](packages/request/2) | request 2 with `request-promise` and `request-promise-native`: bindings (imports, requires, re-exports, `defaults()`), calls and method shortcuts, options objects and undocumented keys, `(err, res, body)` callbacks, and whether the returned request is awaited, chained or used as a stream |
| [`@codemod-models/eslint-8`](packages/eslint/8) | ESLint 8 legacy config: `.eslintrc.{js,cjs,yaml,yml,json}`, the extensionless `.eslintrc`, package.json `"eslintConfig"` and `.eslintignore` read without running them (env, globals, extends and the packages they name, plugins, parser, rules, overrides, settings, ignorePatterns, root), which configs need running, the cascade, inline config comments, installed plugins' `eslint` peers |
| [`@codemod-models/eslint-9`](packages/eslint/9) | ESLint 9 flat config: `eslint.config.{js,mjs,cjs,ts,mts,cts}`, the exported array and its `defineConfig` and `tseslint.config` wrappers, config objects (files, ignores, rules, plugins, languageOptions, linterOptions, settings), global ignores, imports, FlatCompat uses; element, rule, ignore and import edits, new config files |
| [`@codemod-models/js-modules-1`](packages/js-modules/1) | JavaScript's module systems as Node loads them (a concept model): each file's module kind, `require()` calls, CommonJS exports, `__dirname` and `import.meta`, imports and exports, relative specifier resolution, ESM blockers and cycles; require, export, `__dirname` and extension edits; the target's Node version |
| [`@codemod-models/lodash-4`](packages/lodash/4) | Lodash 4: imports and requires, namespace and direct method bindings, call arguments, and unsupported uses |
| [`@codemod-models/moment-2`](packages/moment/2) | Moment 2: factory bindings, chains, format literals and uses that require review |
| [`@codemod-models/date-fns-3`](packages/date-fns/3) | date-fns 3: format reads and builders for formats, imports and invalid-date guards |
| [`@codemod-models/enzyme-3`](packages/enzyme/3) | Enzyme 3: `mount`, `shallow` and `render` calls with their elements and wrapper variables, every wrapper use as a chain of traversals, reads, actions and implementation reaches (`state`, `instance`), selectors parsed (CSS with display names and prop attributes, components, props objects), `configure` and adapters; binding and `configure` removal |
| [`@codemod-models/testing-library-react-16`](packages/testing-library-react/16) | `@testing-library/react` 16 with `dom`, `user-event` and `jest-dom`: renders and their results, queries by variant and type (through `screen`, results, `within`, container-first), container DOM reads, `fireEvent` and user-event calls, jest-dom matchers, implicit roles and test ids; import, render, query, event and container builders |

## Migrations

A migration between majors is its own codemod workflow. It reads with the old
major's model and writes with the new one's, and exports its helpers so other
workflows can compose them.

| Package | Moves |
| --- | --- |
| [`@codemod-models/solid-1-to-2`](packages/solid/1-to-2) | Solid 1.x to 2.0 |
| [`@codemod-models/solid-router-1-to-2`](packages/solid-router/1-to-2) | Solid Router 1.x to 2.x |
| [`@codemod-models/react-18-to-19`](packages/react/18-to-19) | React 18 to 19 |
| [`@codemod-models/next-14-to-15`](packages/next/14-to-15) | Next.js 14 to 15: request APIs awaited, `next` and `eslint-config-next` bumped |
| [`@codemod-models/react-router-5-to-6`](packages/react-router/5-to-6) | React Router 5 to 6: `Switch` to `Routes` with element routes, `Redirect` to `Navigate`, `useHistory` to `useNavigate`, `react-router-dom` bumped when nothing is left |
| [`@codemod-models/next-15-to-16`](packages/next/15-to-16) | Next.js 15 to 16 |
| [`@codemod-models/zustand-4-to-5`](packages/zustand/4-to-5) | Zustand 4 to 5 |
| [`@codemod-models/nuqs-1-to-2`](packages/nuqs/1-to-2) | nuqs 1 to 2 |
| [`@codemod-models/next-16-to-tanstack-start-1`](packages/next/16-to-tanstack-start-1) | A Next.js 16 app router app to TanStack Start 1 |
| [`@codemod-models/drizzle-0-to-1`](packages/drizzle/0-to-1) | Drizzle ORM 0.x to 1.x |
| [`@codemod-models/hono-3-to-4`](packages/hono/3-to-4) | Hono 3 to 4 |
| [`@codemod-models/zod-3-to-4`](packages/zod/3-to-4) | Zod 3 to 4 |
| [`@codemod-models/vue-2-to-3`](packages/vue/2-to-3) | Vue 2 to 3, with its build packages |
| [`@codemod-models/vue-router-3-to-4`](packages/vue-router/3-to-4) | Vue Router 3 to 4 |
| [`@codemod-models/vuex-3-to-4`](packages/vuex/3-to-4) | Vuex 3 to 4 |
| [`@codemod-models/express-4-to-5`](packages/express/4-to-5) | Express 4 to 5, with its `express` and `@types/express` bumps |
| [`@codemod-models/orpc-1-to-2`](packages/orpc/1-to-2) | oRPC 1.x to 2 (2.0.0-beta.54), with its `@orpc` dependencies |
| [`@codemod-models/axum-0.7-to-0.8`](packages/axum/0.7-to-0.8) | Axum 0.7 to 0.8, with its Cargo.toml bumps |
| [`@codemod-models/pydantic-1-to-2`](packages/pydantic/1-to-2) | Pydantic 1 to 2, with its requirements and pyproject bumps |
| [`@codemod-models/sqlalchemy-1-to-2`](packages/sqlalchemy/1-to-2) | SQLAlchemy 1.4 to 2.0, with its requirement bump; typed classes and `select()` on request |
| [`@codemod-models/jest-29-to-vitest-3`](packages/jest/29-to-vitest-3) | Jest 29 to Vitest 3: `@jest/globals` and `jest.*` to `vitest` and `vi`, hoist-safe module mocks, fake-timer options, static `jest.config` to `vitest.config.mjs`, Jest swapped for Vitest in package.json and scripts; Dot's fixtures as specs |
| [`@codemod-models/mocha-10-to-vitest-3`](packages/mocha/10-to-vitest-3) | Mocha 10 with Chai 4 and Sinon 19 to Vitest 3: BDD calls to `vitest` imports, supported `expect` chains to Vitest matchers, local `const` stubs to `vi.fn`/`vi.spyOn`, a `createRequire` bridge for CommonJS, Mocha, Chai and Sinon swapped for Vitest in package.json and scripts (with `include` from Mocha's spec); Dot's fixtures as specs |
| [`@codemod-models/request-2-to-fetch`](packages/request/2-to-fetch) | request 2 and request-promise to the global `fetch`: simple JSON GET and POST calls (awaited, promisified or with a plain callback) moved, the rest flagged, skipped where the target permits Node below 18; Dot's fixtures as specs |
| [`@codemod-models/node-fetch-to-fetch`](packages/node-fetch/to-fetch) | node-fetch 2 and 3 to the global `fetch`: bindings whose every call is buffered and read the same way natively moved to `globalThis.fetch`, the rest flagged, skipped where the target permits Node below 18; Dot's fixtures as specs |
| [`@codemod-models/node-url-parse-to-whatwg`](packages/node/url-parse-to-whatwg) | Legacy `url.parse` to WHATWG `URL` for supported HTTP(S) and root-relative literals and result reads; the rest flagged; Dot's fixtures as specs |
| [`@codemod-models/lodash-to-native`](packages/lodash/to-native) | Replaces proven Lodash 4 calls with native Array, String and Object methods; uses `js-modules-1` to remove unused loads without changing ESM mode; Dot's fixtures as specs |
| [`@codemod-models/moment-2-to-date-fns-3`](packages/moment/2-to-date-fns-3) | Moves allowlisted direct Moment formats to date-fns 3, preserving invalid-date output; reports unsupported calls without rewriting them; Dot's fixtures as specs |
| [`@codemod-models/eslint-8-to-9`](packages/eslint/8-to-9) | A root ESLint 8 `.eslintrc.*` (JS, YAML, JSON, extensionless) to `eslint.config.js` through FlatCompat, with `ignorePatterns` and `.eslintignore` as global ignores; ESLint 9, `@eslint/eslintrc` and `@eslint/js` in package.json when nothing was left and the plugins take 9; Dot's fixtures as specs |
| [`@codemod-models/js-modules-cjs-to-esm`](packages/js-modules/cjs-to-esm) | CommonJS `.js` files to ES modules, all or nothing per file: leading requires to imports, top-level exports to `export`, `__dirname`/`__filename` to an `import.meta.url` shim, callers that still `require()` a moved file flagged, `"type": "module"` where every `.js` file moved; Dot's fixtures as specs |
| [`@codemod-models/enzyme-3-to-testing-library-react-16`](packages/enzyme/3-to-testing-library-react-16) | Enzyme 3 to `@testing-library/react` 16: `const` wrappers in tests whose every use reads the rendered DOM (`text`, `find(sel)` `.length`/`.exists()`/`.text()`, `click` and `change` `simulate` on host trees) to `render` and container reads, the rest flagged; Enzyme setup files and packages swapped for Testing Library where nothing was left and React is 18 or later; Dot's fixtures as specs |

## Other codemods

Codemods built on a model that aren't migrations.

| Package | Does |
| --- | --- |
| [`@codemod-models/next-14-request-api-report`](packages/next/14-request-api-report) | Lists every request API use in a Next.js 14 app, per route (file, route path, API, line); edits nothing |
| [`@codemod-models/react-router-5-dead-routes`](packages/react-router/5-dead-routes) | Lists the routes of a React Router 5 app no link reaches; removes them with `remove=true` |
| [`@codemod-models/jest-29-focused-tests`](packages/jest/29-focused-tests) | Lists the focused (`.only`, `fit`) and skipped (`.skip`, `xit`, `xdescribe`, `.todo`) tests of Jest 29 projects, per file; edits nothing |
| [`@codemod-models/request-2-inventory`](packages/request/2-inventory) | Lists every request and request-promise call (method, URL, callback, stream and pipe use) and what blocks its move to fetch, plus imports no call goes through; edits nothing |
| [`@codemod-models/node-24-legacy-url-report`](packages/node/24-legacy-url-report) | Lists legacy `url.parse` calls and how the results are used; edits nothing |
| [`@codemod-models/lodash-4-inventory`](packages/lodash/4-inventory) | Lists Lodash 4 loads, method calls, and uses beyond direct calls; edits nothing |
| [`@codemod-models/moment-2-inventory`](packages/moment/2-inventory) | Lists Moment factories and their uses; edits nothing |
| [`@codemod-models/date-fns-3-format-inventory`](packages/date-fns/3-format-inventory) | Lists date-fns format calls and their format arguments; edits nothing |
| [`@codemod-models/vitest-3-snapshot-only-tests`](packages/vitest/3-snapshot-only-tests) | Lists the Vitest 3 tests that assert only snapshots, or nothing, per file; edits nothing |
| [`@codemod-models/mocha-10-overspecified-done`](packages/mocha/10-overspecified-done) | Lists the Mocha 10 tests and hooks that take `done` and are `async` or return a promise, which Mocha fails as overspecified; edits nothing |
| [`@codemod-models/sinon-19-unrestored-stubs`](packages/sinon/19-unrestored-stubs) | Lists, per file, the Sinon 19 stubs and spies of object methods that nothing restores (no `.restore()`, sandbox restore or `sinon.restore()`); edits nothing |
| [`@codemod-models/eslint-8-flat-blockers`](packages/eslint/8-flat-blockers) | Lists what blocks moving each ESLint 8 legacy config to flat config (configs that need running, custom parsers and processors, path extends, plugins whose `eslint` peer stops before 9, package.json `"eslintConfig"`, nested configs) and the `/* eslint-env */` comments flat config ignores; edits nothing |
| [`@codemod-models/eslint-9-redundant-rules`](packages/eslint/9-redundant-rules) | Lists, per ESLint 9 flat config, the rules a later config object sets again for the same files and the rules turned off that nothing before enables; edits nothing |
| [`@codemod-models/js-modules-1-esm-blockers`](packages/js-modules/1-esm-blockers) | Lists, per package, what blocks its CommonJS files from going ESM (dynamic, conditional and JSON requires, `require.cache`/`main`, `module` uses, computed or repeated exports, `__dirname` writes, mixed syntax, sloppy `this`), with file and line, and the require cycles among them; edits nothing |
| [`@codemod-models/enzyme-3-implementation-details`](packages/enzyme/3-implementation-details) | Lists, per file, the Enzyme 3 wrapper calls into component implementation (`state`, `setState`, `instance`, `context`, `setContext`) that block a move to Testing Library; edits nothing |
| [`@codemod-models/testing-library-react-16-query-priority`](packages/testing-library-react/16-query-priority) | Lists, per file, `@testing-library/react` 16 queries by test id whose element has a role (with the role query to use instead), and raw `container.querySelector` reads; edits nothing |

Each package's README has its helpers with before and after code, and its
GAPS.md lists the jssg gaps it works around.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { solid } from "@codemod-models/solid-2";

export default async function workflow() {
  await step(forEachFile({ language: "tsx", include: ["src/**/*.tsx"] }, (file) => {
    const root = parse(file).root();
    const m = solid(); // the first helper call on a file throws if its package.json isn't on Solid 2
    for (const effect of m.findEffects(root)) console.log(effect.api, effect.applyNode?.text());
  }));
}
```

A migration imports both majors under their own names:

```ts
import { solid as solid1 } from "@codemod-models/solid-1";
import { solid as solid2 } from "@codemod-models/solid-2";
```

## Developing

The models need jssg 2.1, which isn't published yet. Check out
[codemod/codemod](https://github.com/codemod/codemod) on `engine/2.1` next to
this repo and build its CLI:

```bash
git clone -b engine/2.1 https://github.com/codemod/codemod ../codemod
(cd ../codemod/crates/cli/report-ui && pnpm install && pnpm run build)
(cd ../codemod && cargo build --release -p codemod --bin codemod)

npm install
CODEMOD_BINARY=../codemod/target/release/codemod npm test
```

`npm test` runs every package's specs through that CLI; add
`--workspace packages/solid/2` to run one.
