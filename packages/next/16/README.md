# @codemod-models/next-16

What a Next.js 16 app is made of, for jssg codemods. It covers the routes of both routers, layouts, server actions, route handlers, data fetching, metadata, request APIs, links, proxy.ts (and the deprecated middleware.ts) and next.config. Edit helpers move routes, move pages router pages to the app router, await request APIs, and edit imports, route config and next.config.

It is built only on jssg's public APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/files`, `codemod/deps`) and knows only Next.js. It finds React APIs by import only where Next.js needs them, such as `use(params)`.

It reads and writes Next.js 16 only. Each helper that resolves a file's app checks the major the app's lockfile installs (else the lowest its package.json range takes) and throws on any other, naming the file and the declared range. `next({ checkVersion: false })` skips the check. Unknown options throw.

## A codemod that uses it

This one moves the blog to `/posts`. It moves `app/blog/[slug]/*`, fixes imports into and out of the moved files (relative and `@/` aliases), and repoints every literal `<Link href>`, `router.push`, `redirect()` and `NextResponse.redirect` under `/blog/...`:

```ts
import { commitChanges, step } from "codemod/workflow";
import { next } from "@codemod-models/next-16";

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

## Install

```bash
pnpm add -D codemod   # the peer: codemod >= 2.2.0-0
```

Import it as `@codemod-models/next-16`. `src/index.ts` is the entry; the package ships TypeScript.

## Reading

`const n = next()`. Every helper takes a node of a file, or a path where noted.

| Helper | Gives |
| --- | --- |
| `appOf(nodeOrPath)` | `{ dir, manifest, range, major, version, appDir, pagesDir, configFile, pageExtensions, pageExtensionsUnknown }`; throws when the app isn't on 16 |
| `findApps()` | Every package whose `next` is on 16 (every one, with `checkVersion: false`) |
| `routeOf(nodeOrPath)` | `{ router, kind, file, path, segments, params, slot }`, or null |
| `findRoutes(node?, { kinds })` | Every route file, app router first |
| `layoutsOf(route)` / `segmentFilesOf(route, "loading")` | The files that wrap a route, root first, through groups |
| `routeForLink(node, "/blog/x")` | The canonical page or handler an href reaches (static over dynamic over catch-all); excludes slots and interceptions |
| `findNextImports(node)` / `nextImportOf(id)` / `isNextApi(id, module, name)` | `next/*` imports, through aliases and namespaces. `nextImportOf` can return `{ kind: "unknown", file, line, why }` instead of an import or `null`; `isNextApi` is true only for a proven import. |
| `findServerActions(node)` | `"use server"` module exports and inline actions |
| `findRouteHandlers(node)` | `GET`/`POST`/… of a `route.ts`, or a pages API route (`method: "*"`) |
| `findDataFetching(node)` | `getServerSideProps`, `getStaticProps`, `getStaticPaths`, `getInitialProps`, `generateStaticParams` |
| `findMetadata(node)` / `findSegmentConfig(node)` | `metadata`, `generateMetadata`…; `dynamic`, `revalidate`… with literal values |
| `findRequestApis(node)` | `cookies()`, `headers()`, `draftMode()`, `connection()`, `params`, `searchParams`, each `access: "awaited" \| "read" \| "passed"` |
| `connectionUses(root)` | Potential runtime `connection` sites in `next/server` and `next/server.js`; `handler` proves a direct awaited App Router handler call. Erased inline import types are not runtime sites. |
| `isServerImportType(specifier)` | Proves a `next/server` or `next/server.js` specifier is in an erased TypeScript `import(...)` type rather than a runtime loader. |
| `findNavigations(node, { flagged? })` / `routerModule(receiver)` | Proven literal navigations; an optional `flagged` array receives unknown router origins for literal `push`/`replace`/`prefetch` calls. `routerModule` returns a module string, `null`, or an unknown fact. |
| `middlewareOf(nodeOrPath)` | proxy.ts, else the deprecated middleware.ts: the handler, `config.matcher` |
| `configOf(nodeOrPath)` | An editable next.config object through wrappers, variables and config functions; requires one unambiguous object. For a nonthrowing inventory use `getNextConfig(app)`. |
| `findConfigOptions(config)` / `configOptionOf(config, "images.remotePatterns")` / `configRoutesOf(config, "redirects")` | Options by dotted key; literal redirects, rewrites, headers |
| `getEntryPointRules()` | Rules for `entryPoints(lang, { rules })`: pages, layouts, handlers, metadata, data, proxy, instrumentation |

```ts
const n = next();
n.findRequestApis(root).filter((use) => use.access === "read");
// export default function Page({ params }) { return params.id }   → [{ api: "params", access: "read" }]
// const [p] = await Promise.all([params])                          → access: "awaited"
// return <Post params={params} />                                  → access: "passed"
```

## Reading one app router app

For a codemod that moves an app off Next.js, or audits one. Each reader takes the app (`getAppRouterApp()`) and returns plain facts, so a step can return them and a later step can use them. `@codemod-models/next-16-to-tanstack-start-1` reads the app with these.

| Piece | Gives |
| --- | --- |
| `getAppRouterApps()` | the directories of the target's app router apps (the ones `getAppRouterApp()` counts), sorted: for a workflow that asks which one to take. |
| `getAppRouterApp(dir?)` | the app router app at `dir`, else the target's only one: `{ dir, manifest, configFile, appDir, hasSrc, pageExtensionsUnknown }`. If `pageExtensionsUnknown` is set, any route or convention inventory using the default extensions is provisional. An app whose version can't be read (a `catalog:` ref outside the target) counts. Literal config values chosen by a simple environment flag (`process.env.FLAG === "1" ? "a" : "b"`) are proved data; `pageExtensions` still has to be a literal string array. |
| `getAppRouterFiles(app)` | every file of the app router, with its kind, segments and slot |
| `getGlobalNotFoundFiles(app)` | convention candidates in the selected App Router root, using its page extensions; this does not prove the experimental option enables them |
| `getDocumentLayouts(app)` | layouts with a JSX `<html>` opening tag; not a render analysis through imported components |
| `getRouteModules(app)` | page, layout, boundary and route-handler exports: component props, metadata, viewport, HTTP methods, `generateStaticParams` and segment config. Follows relative named and star re-exports; `unknownExports` flags opaque components, unresolvable exports and unsupported source extensions. |
| `getParallelSlots(app)` | the `@slot` folders next to each layout, by layout file |
| `getMetadataFiles(app)`, `getImageFiles(app)` | root robots, sitemap and manifest script modules; opengraph-image, twitter-image, icon and apple-icon script modules. Static image variants and numbered metadata files are not enumerated. |
| `getSourceFiles(app, { outside? })` | JS and TS modules in the app package (even alongside `src/`), excluding root `public/`, nested packages and conventional build output. Scripts/tests can import Next and are included unless opted out. |
| `getFonts(app, sources)` | the `next/font` and `geist/font` calls of the app and the workspace packages it uses, with file/line, options, existing local files and sites where the Google options can't be represented |
| `googleFontUrl(family, options?)` | Next's Google CSS stylesheet request for supported literal options and known variable axes, or `null` for an unproved request |
| `getStyledJsxCompiler(app)` | Next compiler selection and the effective literal SWC `useLightningcss` setting, or Babel, disabled, or unknown with a reason. Styled JSX syntax itself is read by the styled-jsx model. |
| `getStyleSources(app, outside)` | app and reachable workspace JS/TS sources, plus MDX for diagnostics |
| `getNextConfig(app)` | `null` for absence; `{ kind: "object", file, start, end, wrappers, unknownOptions }` for a single object; `{ kind: "unknown", file, unknownOptions, start: null, end: null }` for unreadable or phase-dependent config. Never choose one branch's edit range. |
| `turbopackAliasFacts(option)` (named export) | last visible `resolveAlias` member of a `turbopack` option, whether other members are unknown, and the wildcard, string, list and conditional shapes of visible entries; it does not evaluate computed targets or resolve files |
| `getProxyFile(app)`, `getInstrumentationFile(app)`, `usesEsModules(app)` | the request boundary (app-relative) and instrumentation file (target-relative) at the selected router's level; `null` for absence or an unknown fact with target-relative `candidates` if ambiguous. `usesEsModules` reads `"type": "module"`. |
| `getPagesApiRoutes(app)` | the pages router's API routes (`pages/api/**`, `src/pages/api/**`) beside the app router, sorted by file: each one's URL and segments, its default export (`function`, `callable` such as `withAuth(handler)`, `other`, `none`), its `config` (a literal's value, or `dynamic`) and its uses of what only Next.js's server runs (`res.revalidate()`, preview and draft mode, `res.socket.server`), with lines |
| `getTracedAssetReads(app)` | statically recognized Node font/image reads and module-relative asset fetches, plus flags for ambiguous reads. This is not Next's complete build trace. |
| `getPackagesImportingNext(app, nextPeers?)`, `getPostcssTailwind(app)` | the app's non-workspace dependencies that list next as a peer (not a source import analysis); the resolved Tailwind PostCSS range when a literal config enables the plugin, `null` for absence, or an unknown fact when the config or range can't be read. Searches the Turbopack project-level names; not a per-stylesheet scan. |
| `getServerExternalPackages()`, `getOwnPackages()` | Next.js 16.5.2's default server externals snapshot; Next.js and the build-only dependencies this model recognizes |
| `getDockerImage(file, dockerfile, appDir)` | what a Dockerfile (read by `@codemod-models/docker-1`) does with the app: its standalone recipes as `ServerRecipe`s, and the instructions that name Next.js's output or CLI |
| `leftInImage(image, rewritten)` | what still names Next.js once the recipes were rewritten by something else, with its line in the new file |

## Editing

Edit helpers return changes for `commitChanges()` and commit nothing. They are strict: when a case would need judgment, they throw with `file:line` and the reason instead of guessing.

| Helper | Does |
| --- | --- |
| `moveRoute(node, from, to)` | Moves a route's files (either router), fixes imports both ways, repoints literal links; dynamic values carry over by name |
| `movePagesRouteToApp(node)` | `pages/blog/[slug].tsx` → `app/blog/[slug]/page.tsx` with `"use client"`, imports fixed; throws on what the app router doesn't have |
| `getPagesRouteBlockers(node)` / `canMovePagesRouteToApp(node)` | Why a page can't move yet: data functions, `next/router`, `next/head`, `_app`, API routes |
| `awaitRequestApis(node)` | `cookies().get()` → `(await cookies()).get()`, `params.id` → `(await params).id`, and makes the function async, as 16 requires; throws in client components and in helpers Next.js doesn't call |
| `replaceNextImport(node, from, to)` | `useRouter` from `next/router` → `next/navigation`; a rename within one module, with its uses |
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

## Tests

Reader and writer tests run as workflow steps in the codemod CLI on inline apps:

```ts
test("awaitRequestApis awaits params reads in a page", async () => {
  const target = app({ "app/[id]/page.tsx": `export default function Page({ params }) { return params.id; }` });
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("app/[id]/page.tsx").root())), target);
  assert.equal(changes["app/[id]/page.tsx"], `export default async function Page({ params }) { return (await params).id; }`);
});
```

```bash
npm test
npm run typecheck
```

GAPS.md lists what jssg would need for this model to do more.


### Installed public static MIME contract

`NEXT_PUBLIC_MIME_PROBE` (from `@codemod-models/next-16/public-mime`) is a data-only Node probe for workflow hosts: run
`node --input-type=module -e "$probe" "$appDepth"` from the selected app directory,
where `appDepth` is the number of directories back to the physical migration
root. It prints `next-send-html-js` only when the app-resolved Next 16 package has
the recognized `serve-static` adapter and the known compiled `send` bundle
containing `mime@1.6.0` (ignoring only the ncc entry identifier). A version string
is not proof. It executes neither the installed package nor application code.
No output means unverified, not that Next and the target default to the same MIME.

### next-intl and page extensions

For `next.config.ts` in the app directory, the extension reader can prove the
single string-argument `next-intl/plugin` factory and direct default-exported
wrapper preserve the stable inner config's literal `pageExtensions` (or Next's
defaults). It requires the direct, readable, fingerprinted npm install of an admitted next-intl 4 release;
the separate next-intl model describes the fingerprint and limits. A package's
own `next-intl` export and nonstandard loader placement are not used as this
proof. A readable
JSON tsconfig without `extends` or `baseUrl` is required; `paths` is accepted only
when no key can match `next-intl/plugin`. Wrapper aliases, other overloads, config
mutation, inherited configs, unknown resolution and unsupported syntax remain
uncertain. Ordinary scalar array operations in a config can likewise be refused
when the existing config stability proof cannot establish them. This fact does
not migrate next-intl's runtime integration.

The config-stability proof also accepts a bounded set of immutable string/array
data expressions via the ECMAScript model: string-array spreads, `join` and
`includes`, string template substitutions and ambient environment reads with
string fallbacks. This checks that those statements do not change the config;
it does not make computed `pageExtensions` a literal or admit arbitrary calls.
It also handles a string list split by a literal separator, trimmed by a unary
callback and filtered by the unshadowed `Boolean`, conditional string-list
spreads, optional-string templates, and immutable JSON-like record-array spreads.

### Request-time connection

`next().connectionUses(root)` marks direct awaited calls inside App Router
HTTP method exports. Deferred callbacks, other function bodies, module-level
uses, cache directives, explicit dynamic settings and unclassified reads don't
get that mark. This is a conservative site classification, not a guarantee
about whether Next prerenders a route. See `tests/connection.test.ts`.

`@codemod-models/next-16/metadata-fields` is dependency-free so migrations
can resolve dynamic App Router metadata at request time. `resolveAppleWebApp`
distinguishes boolean opt-in from the defaults on an options object.

`next().findStaticImageModules(root)` records literal ESM requests for the
built-in image extensions, including re-exports, namespace and dynamic
imports. It does not claim a file exists. Resource queries, declarations and
type-only imports are not ordinary asset requests. Check `stockImageLoader`
separately: unoptimized delivery still has object imports, but disabled image
imports, custom build rules and unreadable config do not establish that shape.
