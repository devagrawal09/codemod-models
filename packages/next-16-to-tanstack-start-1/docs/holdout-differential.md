# Next 16 holdout follow-up

## 4. Server export conditions

Next 16.2's production build selects `react-server` for App Router request handlers, generated metadata routes, server actions, and `proxy.ts`. Start's page SSR must keep the normal React exports, but its server route table used to pull the handler implementations into SSR as well. The migration now loads these implementations from a separate entry in Start's existing RSC build. Nitro follows the compiled proxy entry when bundling the public asset guard, so the copied `.output` has the same code as the checkout build. Pages API handlers are not changed.

| Fixture | Next start | Start before | Start build, isolated `.output`, and Vite dev after |
| --- | --- | --- | --- |
| GET `/api/message` (`next-intl`) | 200, translated message and request header | 500, client-export exception | 200, same message and request header |
| `webapp.webmanifest/route.ts` | 200, `react-server` | 200, default export condition | 200, `react-server` |
| `manifest.ts`, `robots.ts`, `sitemap.ts` | 200, `react-server` | Not measured for these file conventions | 200, `react-server` |
| Action implementation called by a server page | 200, `react-server` | 200, `react-server` | 200, `react-server` |
| `proxy.ts` header on page, routes and a covered asset | `react-server` | `default` on page and routes | `react-server` on all rows |

## 5. Inherited TypeScript aliases

The migration follows relative and package `extends`, including ordered arrays, before adding its own aliases. Like TypeScript, it replaces rather than merges a `paths` map when a later config defines it. Without `baseUrl`, an inherited map starts in the config that declared it. With `baseUrl`, all targets start there, including the generated aliases. The original `extends` remains. If an input can't be resolved, the migration reports it and leaves `paths` alone rather than hiding the unknown inherited aliases.

| Fixture | Next 16.2 | Start before | Start after |
| --- | --- | --- | --- |
| Split tsconfig, `@/value` in proxy | Resolves | Outside replay: Vite unresolved import | Alias retained in generated TypeScript and Vite config |
| Relative base + linked config package + array override, proxy sets a response header | 200, `x-from-path: from-inherited-path` | Not rerun for this expanded fixture | Built and served 200 with the same header |

Vite's own config reader still has to support the original `extends`. In the expanded fixture, TypeScript accepts a bare package whose manifest redirects `tsconfig` to a nonstandard filename; Vite 8 did not. Use an explicit config subpath or the conventional `tsconfig.json` in such packages.
