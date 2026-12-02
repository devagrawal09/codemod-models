import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./helpers.ts";

const ROOT = `import { createRootRoute } from '@tanstack/react-router'\nexport const Route = createRootRoute({})\n`;
const route = (id: string, options = "{}") => `import { createFileRoute } from '@tanstack/react-router'\nexport const Route = createFileRoute('${id}')(${options})\n`;

/** Parse one target file inside the step. */
const PARSE = `const parseFile = (path: string) => parse({ text: files.read(path), path }).root();`;

test("routes nest under the nearest route whose id contains theirs", async () => {
  const run = await inStep(
    app({
      "src/routes/__root.tsx": ROOT,
      "src/routes/posts.tsx": route("/posts"),
      "src/routes/posts.$postId.tsx": route("/posts/$postId"),
      "src/routes/posts_.$postId.edit.tsx": route("/posts_/$postId/edit"),
      "src/routes/_auth.tsx": route("/_auth"),
      "src/routes/_auth/dashboard.tsx": route("/_auth/dashboard"),
    }),
    "return tanstackRouter().findRoutes().map((r) => [r.id, r.parentId]);",
  );
  assert.deepEqual(run.output, [
    ["__root__", null],
    ["/_auth", "__root__"],
    ["/_auth/dashboard", "/_auth"],
    ["/posts", "__root__"],
    ["/posts/$postId", "/posts"],
    ["/posts_/$postId/edit", "__root__"],
  ]);
});

test("a .lazy file folds into the route it splits", async () => {
  const run = await inStep(
    app({ "src/routes/settings.tsx": route("/settings"), "src/routes/settings.lazy.tsx": `import { createLazyFileRoute } from '@tanstack/react-router'\nexport const Route = createLazyFileRoute('/settings')({})\n` }),
    "return tanstackRouter().findRoutes().map((r) => [r.id, r.file, r.lazyFile]);",
  );
  assert.deepEqual(run.output, [["/settings", "src/routes/settings.tsx", "src/routes/settings.lazy.tsx"]]);
});

test("routeOf finds the route of a Route imported from a route file", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.$postId.tsx": route("/posts/$postId"),
      "src/components/Post.tsx": `import { Route } from '../routes/posts.$postId'\nexport function Post() { const { postId } = Route.useParams(); return postId }\n`,
    }),
    `${PARSE}
     const r = tanstackRouter();
     const use = parseFile("src/components/Post.tsx").find({ rule: { pattern: "Route.useParams()" } })!.field("function")!.field("object")!;
     return r.routeOf(use)?.id;`,
  );
  assert.equal(run.output, "/posts/$postId");
});

test("loaders, loader deps and search validation come from the route's options", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.tsx": route(
        "/posts",
        `{\n  validateSearch: z.object({ page: z.number() }),\n  loaderDeps: ({ search }) => ({ page: search.page }),\n  loader: ({ deps }) => fetchPosts(deps.page),\n}`,
      ),
    }),
    `${PARSE}
     const r = tanstackRouter();
     const root = parseFile("src/routes/posts.tsx");
     const [loader] = r.findLoaders(root);
     const [search] = r.findSearchValidators(root);
     return [loader.routeId, loader.node.text(), loader.depsNode?.text(), search.node.text()];`,
  );
  assert.deepEqual(run.output, ["/posts", "({ deps }) => fetchPosts(deps.page)", "({ search }) => ({ page: search.page })", "z.object({ page: z.number() })"]);
});

test("code-based routes are definitions with their path and parent", async () => {
  const run = await inStep(
    app({
      "src/router.tsx": `import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
const rootRoute = createRootRoute()
const postsRoute = createRoute({ getParentRoute: () => rootRoute, path: 'posts', loader: () => [] })
export const router = createRouter({ routeTree: rootRoute.addChildren([postsRoute]) })
`,
    }),
    `${PARSE}
     return tanstackRouter().findRouteDefinitions(parseFile("src/router.tsx")).map((d) => [d.kind, d.path, d.parentNode?.text() ?? null]);`,
  );
  assert.deepEqual(run.output, [["root", null, null], ["code", "posts", "rootRoute"]]);
});

const NAVIGATIONS = `import { Link as RouterLink, Navigate, redirect, useNavigate, useRouter, linkOptions, createLink } from '@tanstack/react-router'
import * as TSR from '@tanstack/react-router'
import { Link } from './ui/link'
const ButtonLink = createLink(Button)
export function Nav() {
  const navigate = useNavigate()
  const router = useRouter()
  const go = () => { navigate({ to: '/posts/$postId', params: { postId: '1' } }); router.navigate({ to: '/about' }) }
  if (!user) throw redirect({ to: '/login', search: { next: '/me' } })
  const opts = linkOptions({ to: '/settings' })
  return <>
    <RouterLink to="/posts" search={{ page: 2 }}>Posts</RouterLink>
    <TSR.Link to={'/users'} />
    <ButtonLink to="/billing" />
    <Navigate to="/home" />
    <Link to="/not-the-router">Local</Link>
  </>
}
`;

test("navigations are found through aliases, namespaces and createLink, and not local components", async () => {
  const run = await inStep(
    app({ "src/Nav.tsx": NAVIGATIONS, "src/ui/link.tsx": `export function Link(props: any) { return <a {...props} /> }\n` }),
    `${PARSE}
     return tanstackRouter().findNavigations(parseFile("src/Nav.tsx")).map((n) => [n.kind, n.to]);`,
  );
  assert.deepEqual(run.output, [
    ["navigate", "/posts/$postId"],
    ["navigate", "/about"],
    ["redirect", "/login"],
    ["link-options", "/settings"],
    ["link", "/posts"],
    ["link", "/users"],
    ["link", "/billing"],
    ["navigate-component", "/home"],
  ]);
});

test("a Link re-exported through a workspace barrel is the router's", async () => {
  const run = await inStep(
    app({
      "src/router-exports.ts": `export { Link } from '@tanstack/react-router'\n`,
      "src/Nav.tsx": `import { Link } from './router-exports'\nexport const Nav = () => <Link to="/posts" />\n`,
    }),
    `${PARSE}
     return tanstackRouter().findNavigations(parseFile("src/Nav.tsx")).map((n) => n.to);`,
  );
  assert.deepEqual(run.output, ["/posts"]);
});

test("a router imported from another module navigates, in a .ts file", async () => {
  const run = await inStep(
    app({
      "src/router.ts": `import { createRouter } from '@tanstack/react-router'\nexport const router = createRouter({})\n`,
      "src/go.ts": `import { router } from './router'\nexport const go = () => router.navigate({ to: '/posts' })\n`,
    }),
    `${PARSE}
     return tanstackRouter().findNavigations(parseFile("src/go.ts")).map((n) => n.to);`,
  );
  assert.deepEqual(run.output, ["/posts"]);
});

test("route reads name the route through from, Route and getRouteApi", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.tsx": route("/posts", "{ component: Posts }") + `function Posts() { const { page } = Route.useSearch(); return page }\n`,
      "src/components/Pager.tsx": `import { useSearch, getRouteApi, useParams } from '@tanstack/react-router'
const api = getRouteApi('/posts/$postId')
export function Pager() {
  const a = useSearch({ from: '/posts' })
  const b = api.useParams()
  const c = useParams({ strict: false })
  return [a, b, c]
}
`,
    }),
    `${PARSE}
     const r = tanstackRouter();
     return ["src/routes/posts.tsx", "src/components/Pager.tsx"].flatMap((f) => r.findRouteReads(parseFile(f)).map((x) => [x.hook, x.routeId, x.strict]));`,
  );
  assert.deepEqual(run.output, [
    ["useSearch", "/posts", true],
    ["useSearch", "/posts", true],
    ["useParams", "/posts/$postId", true],
    ["useParams", null, false],
  ]);
});
