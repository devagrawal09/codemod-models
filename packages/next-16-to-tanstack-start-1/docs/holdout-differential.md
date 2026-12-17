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
