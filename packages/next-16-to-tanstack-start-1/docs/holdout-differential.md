# Next 16 holdout follow-up

## 4. Server export conditions and request overrides

The production Next 16.4.6 control selects `react-server` for App Router request handlers, generated metadata routes, server actions, and `proxy.ts`. Start's page SSR must keep the normal React exports, but its server route table used to pull the handler implementations into SSR as well. The migration now loads these implementations from a separate entry in Start's existing RSC build. Nitro follows the compiled proxy entry when bundling the public asset guard, so the copied `.output` has the same code as the checkout build. Pages API handlers are not changed.

| Fixture | Next start | Start before | Start build, isolated `.output`, and Vite dev after |
| --- | --- | --- | --- |
| GET `/api/message` (`next-intl`) | 200, translated message and request header | 500, client-export exception | 200, same message and request header |
| `webapp.webmanifest/route.ts` | 200, `react-server` | 200, default export condition | 200, `react-server` |
| `manifest.ts`, `robots.ts`, `sitemap.ts` | 200, `react-server` | Not measured for these file conventions | 200, `react-server` |
| Action implementation called by a server page | 200, `react-server` | 200, `react-server` | 200, `react-server` |
| `proxy.ts` header on page, routes and a covered asset | `react-server` | `default` on page and routes | `react-server` on all rows |

| Server graph and startup | Next 16.4.6 | Built Start, isolated `.output`, Vite dev |
| --- | --- | --- |
| `register()` startup hook: conditional import | Once, `react-server` | Once, `default` (Nitro startup graph) |
| First proxy-covered public request with a delayed `register()` | `200`; proxy sees registration complete | `200`; proxy sees registration complete. Before the guard waited for Nitro readiness, built Start returned the file while registration was pending. |
| First proxy-covered public request with a rejecting `register()` | `500`, `Internal Server Error`, no content type; proxy does not run and no file bytes served | Same. Before checking the startup outcome, built Start ran the proxy and served the file with `200` after rejection. |
| First page request with a rejecting `register()` (separate server boot) | `500`, `Internal Server Error`, no content type; proxy does not run | Same |
| Request groups sharing a module instance | `{proxy, public-file proxy}`, `{handler}`, `{page, render action, posted action}` | One instance across all six |
| Module-local state initialized by `register()` | Separate instance; not shared with any measured request entry point | Same |
| Request boundary markers | Handler accepts `server-only`, rejects `client-only`; client component renders on page | Same (negative boundary checked with the build) |

`next()` and `rewrite()` pass request header replacements by **response object identity**. The server copies share a `WeakMap`; the pipeline doesn't reconstruct overrides from wire headers. A page check uses the full replacement, including removals. For an action already approved for its page, a same-page rewrite can supply those overrides without changing the page used to authorize the call.

| Proxy override | Next 16.4.6 | Built Start, isolated `.output`, Vite dev |
| --- | --- | --- |
| `next()` sets absent / replaces supplied / removes supplied | `server-set` / `server-replace` / absent | Same |
| `rewrite()` sets absent / replaces supplied / removes supplied | `server-set` / `server-replace` / absent | Same |
| Client supplies an untrusted auth-like value; policy drops it | Absent | Absent |

In each row a dynamic page, a handler, a render-time action call and a real action POST observed the same header. The Start POST also carried the page check's proxy response marker, proving that it checked the page rather than the transport URL. The rewrite changes the same page's query. A separately evaluated stand-in test verifies that copying a response's headers does not convey its overrides.

## 5. Inherited TypeScript aliases

The migration follows relative and package `extends`, including ordered arrays, before adding its own aliases. Like TypeScript, it replaces rather than merges a `paths` map when a later config defines it. Without `baseUrl`, an inherited map starts in the config that declared it. With `baseUrl`, all targets start there, including the generated aliases. The original `extends` remains. If an input can't be resolved, the migration reports it and leaves `paths` alone rather than hiding the unknown inherited aliases.

| Fixture | Next 16.2 | Start before | Start after |
| --- | --- | --- | --- |
| Split tsconfig, `@/value` in proxy | Resolves | Outside replay: Vite unresolved import | Alias retained in generated TypeScript and Vite config |
| Relative base + linked config package + array override, proxy sets a response header | 200, `x-from-path: from-inherited-path` | Not rerun for this expanded fixture | Built and served 200 with the same header |

Vite's own config reader still has to support the original `extends`. In the expanded fixture, TypeScript accepts a bare package whose manifest redirects `tsconfig` to a nonstandard filename; Vite 8 did not. Use an explicit config subpath or the conventional `tsconfig.json` in such packages.

The migration rejects package `exports` and `tsconfig` targets outside the declaring package and leaves inherited paths alone. When the nearest pnpm store has two physical matches and no readable installed config, it flags the ambiguity, does not fall back to an ancestor, and leaves the entire `tsconfig.json` unchanged (writer test covers comments and Next-specific options).

## 6. Retained Jest projects

A conventional single-project config with one recognized CommonJS `ts-jest` transform keeps its transform, mappings and setup. The migration adds missing Next stand-in aliases, retries the import condition only for the 9 specifiers observed to need it, and puts an SWC transform for JS files in the 19 measured Start/Nitro ESM packages ahead of the app's transform. A broad app transform still handles application files; unrelated packages such as `@tanstack/react-query` are not added. Configs with custom resolvers, ESM, multiple transforms/projects, or a config path selected with `jest --config` are flagged and left unchanged.

| Fixture | Next | Start before | Start after |
| --- | --- | --- | --- |
| Controller loads `next/cache` and uses `NextRequest` | Local control passes; outside app 15/15 | Outside app stops collecting on Start package resolution | Same local control passes with the original `ts-jest` transform |
| Instrumentation imports Nitro's real plugin | Local control passes | Outside app stops collecting on Nitro ESM | Same local control loads the generated module and passes |
| App-owned JS overlaps the broad `ts-jest` JS/TS pattern | Uses app transform | Not measured | App JS still uses `ts-jest`; only the verified dependency files use SWC |
| Assertions on the old layout wrapper or `NEXT_RUNTIME` startup branches | App-specific | Expectation doesn't describe the migrated app | Adapt the test; the migration doesn't rewrite the assertion |

The local comparison is 2/2 suites and 2/2 cases on both frameworks. It does not rerun the full Nexdrive test suite. The local fixture pins Babel's optional Vite peer to 7.x to avoid an npm Babel 7/8 peer conflict unrelated to Jest collection.
