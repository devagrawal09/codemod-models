# @codemod-models/next-15

What a Next.js 15 app is made of, for jssg codemods. It covers the routes of both routers, layouts, server actions, route handlers, data fetching, metadata, request APIs, links, middleware.ts and next.config. Edit helpers move routes, move pages router pages to the app router, await request APIs, and edit imports, route config and next.config.

It is built only on jssg's public APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/files`, `codemod/deps`) and knows only Next.js. It finds React APIs by import only where Next.js needs them, such as `use(params)`.

It reads and writes Next.js 15 only. Each helper that resolves a file's app checks the major the app's lockfile installs (else the lowest its package.json range takes) and throws on any other, naming the file and the declared range. `next({ checkVersion: false })` skips the check. Unknown options throw.

## A codemod that uses it

This one moves the blog to `/posts`. It moves `app/blog/[slug]/*`, fixes imports into and out of the moved files (relative and `@/` aliases), and repoints every literal `<Link href>`, `router.push`, `redirect()` and `NextResponse.redirect` under `/blog/...`:

```ts
import { commitChanges, step } from "codemod/workflow";
import { next } from "@codemod-models/next-15";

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

`examples/inventory/workflow.ts` reads a whole Next.js 15 app: its routes, handlers, actions, request APIs, links and `next/*` imports. With `--param fix=true` it awaits every request API read it safely can.

## Install

```bash
pnpm add -D codemod   # the peer: codemod >= 2.1 (engine/2.1)
```

Import it as `@codemod-models/next-15`. `src/index.ts` is the entry; the package ships TypeScript.

## Reading

`const n = next()`. Every helper takes a node of a file, or a path where noted.

| Helper | Gives |
| --- | --- |
| `appOf(nodeOrPath)` | `{ dir, manifest, range, major, version, appDir, pagesDir, configFile, pageExtensions }`; throws when the app isn't on 15 |
| `findApps()` | Every package whose `next` is on 15 (every one, with `checkVersion: false`) |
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
| `findRouteProps(node)` | The functions Next.js gives `params` and `searchParams` (pages, layouts, metadata functions, route handlers), with the parameter that takes them and its type |
| `findNavigations(node)` | Literal hrefs of `<Link>`, `router.push/replace/prefetch`, `redirect`, `NextResponse.redirect/rewrite` |
| `middlewareOf(nodeOrPath)` | middleware.ts: the handler, `config.matcher` |
| `configOf(nodeOrPath)` | next.config's object through wrappers (`withSentryConfig(withMDX()(config))`), variables and config functions |
| `findConfigOptions(config)` / `configOptionOf(config, "images.remotePatterns")` / `configRoutesOf(config, "redirects")` | Options by dotted key; literal redirects, rewrites, headers |
| `entryPointRules()` | Rules for `entryPoints(lang, { rules })`: pages, layouts, handlers, metadata, data, middleware, instrumentation |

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
| `awaitRequestApis(node)` | `cookies().get()` → `(await cookies()).get()`, `params.id` → `(await params).id` (with a `;` in front when the line before has none), and makes the function async, which removes 15's warning for synchronous reads; throws in client components and in helpers Next.js doesn't call. `{ unwrapProps: true }` awaits a destructured `params` or `searchParams` once into a local instead (`({ params: nextParams }) => { const params = await nextParams; … }`) when it's read or handed to a helper of the same file |
| `promiseRouteProps(node)` | Types route props as 15 passes them: `{ params: { slug: string } }` → `{ params: Promise<{ slug: string }> }`, and `props: Props` (a type or interface of the file) → `Omit<Props, "params"> & { params: Promise<Props["params"]> }`; leaves imported or generic types, client components and pages the file calls itself |
| `replaceNextImport(node, from, to)` | `useRouter` from `next/router` → `next/navigation`; `unstable_after` → `after` in `next/server`, with its uses |
| `setSegmentConfig(node, "dynamic", '"force-static"')` / `addDirective(node, "use client")` | Adds or replaces route config; adds a directive once |
| `setConfigOption` / `removeConfigOption` / `renameConfigOption` | next.config by dotted key: `renameConfigOption(config, "experimental.turbo", "turbopack")` (15.3 moved it) |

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

## Tests

49 specs. Each one is a function that runs as a workflow step in the engine/2.1 CLI on an inline app, so a test reads as the codemod it checks:

```ts
test("a page with getServerSideProps can't move, and the error says why", async () => {
  const target = app({ "pages/p.tsx": `export default function P() {}\nexport async function getServerSideProps() { return { props: {} }; }` });
  assert.match(await errorOf(() => next().movePagesRouteToApp(parseFile("pages/p.tsx").root()), target), /getServerSideProps at pages\/p\.tsx:2/);
});
```

```bash
CODEMOD_BINARY=<engine/2.1 build>/codemod node --test "tests/**/*.test.ts"
pnpm typecheck
```

GAPS.md lists what jssg would need for this model to do more.
