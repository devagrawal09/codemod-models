import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./helpers.ts";

const ROOT = `import { createRootRoute } from '@tanstack/react-router'\nexport const Route = createRootRoute({})\n`;
const route = (id: string, options = "{}") => `import { createFileRoute } from '@tanstack/react-router'\nexport const Route = createFileRoute('${id}')(${options})\n`;

/** Parse one target file inside the step. */
const PARSE = `const parseFile = (path: string) => parse({ text: files.read(path), path }).root();`;

test("[known CLI bug] bare Router model import loses cross-file Route definitions", async () => {
  const target = app({
    "src/routes/posts.tsx": route("/posts"),
    "src/components/Post.tsx": `import { Route } from '../routes/posts'; export const post = Route.useParams();`,
  });
  const probe = (prime: string) => `${PARSE}
    const use = parseFile("src/components/Post.tsx").find("Route.useParams()")!.field("function")!.field("object")!;
    ${prime}
    return tanstackRouter().routeOf(use)?.id ?? null;`;
  const expected = "/posts";
  const actual = (await inStep(target, probe(""), "", [], true)).output;
  assert.notEqual(actual, expected, "CLI bug fixed: remove the expected failure");
  assert.equal(actual, null);
  assert.equal((await inStep(target, probe('symbols("tsx").definition.get(use);'), "", [], true)).output, expected);
});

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

test("beforeLoad is found with the route it guards", async () => {
  const run = await inStep(
    app({
      "src/routes/_auth.tsx": route("/_auth", "{ beforeLoad: ({ context }) => { if (!context.user) throw new Error('no user') }, loader: () => 1 }"),
      "src/routes/about.tsx": route("/about", "{ loader: () => 2 }"),
    }),
    `${PARSE}
     const { findBeforeLoads } = tanstackRouter();
     return ["src/routes/_auth.tsx", "src/routes/about.tsx"].flatMap((f) => findBeforeLoads(parseFile(f)).map((b) => [b.routeId, b.node.kind()]));`,
  );
  assert.deepEqual(run.output, [["/_auth", "arrow_function"]]);
});
