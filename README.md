# @jssg-models/next

What a Next.js app is made of, for jssg codemods. It covers the routes of both routers, layouts, server actions, route handlers, data fetching, metadata, request APIs, links, proxy/middleware and next.config. Edit helpers move routes, move pages router pages to the app router, await request APIs and rename what Next.js 16 renamed.

It is built only on jssg's public APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/files`, `codemod/deps`) and knows only Next.js. It finds React APIs by import only where Next.js needs them, such as `use(params)`.

It covers Next.js 16 (current) and 15 (previous). The major comes from the app's package.json and lockfile, and `next({ version: 15 })` forces one. Any other major throws.

## A codemod that uses it

This one moves the blog to `/posts`. It moves `app/blog/[slug]/*`, fixes imports into and out of the moved files (relative and `@/` aliases), and repoints every literal `<Link href>`, `router.push`, `redirect()` and `NextResponse.redirect` under `/blog/...`:

```ts
import { commitChanges, step } from "codemod/workflow";
import { next } from "@jssg-models/next";

export default async () => {
  await step("Move the blog to /posts", () => {
    commitChanges(next().moveRoute("app/page.tsx", "/blog/[slug]", "/posts/[slug]"));
  });
};
```

```diff
- app/blog/[slug]/page.tsx    + app/posts/[slug]/page.tsx
  // app/page.tsx
- import { Post } from "./blog/[slug]/post";
+ import { Post } from "./posts/[slug]/post";
- <Link href="/blog/hello?ref=home">
+ <Link href="/posts/hello?ref=home">
```

`examples/inventory/workflow.ts` reads a whole app: its routes, handlers, actions, request APIs, links and `next/*` imports. With `--param fix=true` it awaits every request API read it safely can.

## Install

```bash
git clone next.bundle next && cd next
pnpm add -D codemod   # the peer: codemod >= 2.1 (engine/2.1)
```

Import it as `@jssg-models/next`. `src/index.ts` is the entry; the package ships TypeScript.

## Reading

`const n = next()`. Every helper takes a node of a file, or a path where noted.

| Helper | Gives |
| --- | --- |
| `appOf(nodeOrPath)` | `{ dir, major, version, appDir, pagesDir, configFile, pageExtensions }` |
| `findApps()` | Every package that declares `next` |
| `majorOf(nodeOrPath)` | What differs on this major: `{ boundaryFiles, requestApis, cacheTag, cacheLife }` |
| `routeOf(nodeOrPath)` | `{ router, kind, file, path, segments, params, slot }`, or null |
| `findRoutes(node?, { kinds })` | Every route file, app router first |
| `layoutsOf(route)` / `segmentFilesOf(route, "loading")` | The files that wrap a route, root first, through groups |
| `routeForLink(node, "/blog/x")` | The page or handler an href reaches (static over dynamic over catch-all) |
| `findNextImports(node)` / `nextImportOf(id)` / `isNextApi(id, module, name)` | `next/*` imports, through aliases and namespaces |
| `findServerActions(node)` | `"use server"` module exports and inline actions |
| `findRouteHandlers(node)` | `GET`/`POST`/… of a `route.ts`, or a pages API route (`method: "*"`) |
| `findDataFetching(node)` | `getServerSideProps`, `getStaticProps`, `getStaticPaths`, `getInitialProps`, `generateStaticParams` |
| `findMetadata(node)` / `findSegmentConfig(node)` | `metadata`, `generateMetadata`…; `dynamic`, `revalidate`… with literal values |
| `findRequestApis(node)` | `cookies()`, `headers()`, `draftMode()`, `connection()`, `params`, `searchParams`, each `access: "awaited" \| "read" \| "passed"` |
| `findNavigations(node)` | Literal hrefs of `<Link>`, `router.push/replace/prefetch`, `redirect`, `NextResponse.redirect/rewrite` |
| `middlewareOf(nodeOrPath)` | proxy.ts (16) or middleware.ts: the handler, `config.matcher` |
| `configOf(nodeOrPath)` | next.config's object through wrappers (`withSentryConfig(withMDX()(config))`), variables and config functions |
| `findConfigOptions(config)` / `configOptionOf(config, "images.remotePatterns")` / `configRoutesOf(config, "redirects")` | Options by dotted key; literal redirects, rewrites, headers |
| `entryPointRules()` | Rules for `entryPoints(lang, { rules })`: pages, layouts, handlers, metadata, data, proxy, instrumentation |

```ts
const n = next();
n.findRequestApis(root).filter((use) => use.access === "read");
// export default function Page({ params }) { return params.id }   → [{ api: "params", access: "read" }]
// const [p] = await Promise.all([params])                          → access: "awaited"
// return <Post params={params} />                                  → access: "passed"
```

## Editing

Edit helpers return changes for `commitChanges()` and commit nothing. They are strict: when a case would need judgment, they throw with `file:line` and the reason instead of guessing.

| Helper | Does |
| --- | --- |
| `moveRoute(node, from, to)` | Moves a route's files (either router), fixes imports both ways, repoints literal links; dynamic values carry over by name |
| `movePagesRouteToApp(node)` | `pages/blog/[slug].tsx` → `app/blog/[slug]/page.tsx` with `"use client"`, imports fixed; throws on what the app router doesn't have |
| `pagesRouteBlockers(node)` / `canMovePagesRouteToApp(node)` | Why a page can't move yet: data functions, `next/router`, `next/head`, `_app`, API routes |
| `awaitRequestApis(node)` | `cookies().get()` → `(await cookies()).get()`, `params.id` → `(await params).id`, and makes the function async; throws in client components and in helpers Next.js doesn't call |
| `migrateMiddlewareToProxy(nodeOrPath)` | 16 only: middleware.ts → proxy.ts, `middleware` export → `proxy` |
| `replaceNextImport(node, from, to)` | `useRouter` from `next/router` → `next/navigation`; `unstable_cacheTag` → `cacheTag` with its uses |
| `setSegmentConfig(node, "dynamic", '"force-static"')` / `addDirective(node, "use client")` | Adds or replaces route config; adds a directive once |
| `setConfigOption` / `removeConfigOption` / `renameConfigOption` | next.config by dotted key: `renameConfigOption(config, "experimental.turbo", "turbopack")` |

```ts
// app/[id]/page.tsx, before
export default function Page({ params }) { return params.id; }
// after commitChanges(next().awaitRequestApis(root))
export default async function Page({ params }) { return (await params).id; }
```

```ts
// pages/p.tsx has getServerSideProps:
next().movePagesRouteToApp(root);
// Error: pages/p.tsx can't move to the app router:
// - getServerSideProps at pages/p.tsx:2 has no app router equivalent in place; the page's data must be fetched in a server component
```

## Majors

| | 15 | 16 |
| --- | --- | --- |
| Request boundary | middleware.ts | proxy.ts (middleware.ts still runs, deprecated) |
| `cookies()`, `params`… | Sync reads deprecated | Must be awaited |
| Cache tags | `unstable_cacheTag`, `unstable_cacheLife` | `cacheTag`, `cacheLife` |

These live in one table in `src/project.ts` (`MAJORS`), which helpers read instead of checking the major themselves.

## Tests

91 specs. Each one is a function that runs as a workflow step in the engine/2.1 CLI on an inline app, so a test reads as the codemod it checks:

```ts
test("awaitRequestApis awaits params reads in a page", async () => {
  const target = app({ "app/[id]/page.tsx": `export default function Page({ params }) { return params.id; }` });
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("app/[id]/page.tsx").root())), target);
  assert.equal(changes["app/[id]/page.tsx"], `export default async function Page({ params }) { return (await params).id; }`);
});
```

```bash
CODEMOD_BINARY=<engine/2.1 build>/codemod node --test tests/*.test.ts   # about 6s
pnpm typecheck
```

GAPS.md lists what jssg would need for this model to do more.
