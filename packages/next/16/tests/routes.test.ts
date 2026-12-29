// Routes, the files that wrap them, and where a link goes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

test("a link targets the canonical page, not a slotless interception", async () => {
  const fixture = app({
    "app/feed/(..)photo/[id]/page.tsx": "",
    "app/feed/(.)missing/page.tsx": "",
    "app/photo/[id]/page.tsx": "",
    "app/feed/(..)photo/(.)preview/[id]/page.tsx": "",
  });
  assert.deepEqual(await inStep(() => {
    const n = next();
    const node = parseFile("app/photo/[id]/page.tsx").root();
    const nested = n.routeOf("app/feed/(..)photo/(.)preview/[id]/page.tsx")!;
    return [n.routeForLink(node, "/photo/1")?.file, n.routeForLink(node, "/feed/missing"), nested.path, nested.params];
  }, fixture), ["app/photo/[id]/page.tsx", null, "/photo/(.)preview/[id]", ["id"]]);
});
const C = "export default function C({ children }) { return children }";

test("routeOf tells a page from a layout and a route handler", async () => {
  const target = app({ "app/page.tsx": C, "app/layout.tsx": C, "app/api/route.ts": "export function GET() {}" });
  const kinds = await inStep(() => ["app/page.tsx", "app/layout.tsx", "app/api/route.ts", "app/x.ts"].map((f) => next().routeOf(f)?.kind ?? null), target);
  assert.deepEqual(kinds, ["page", "layout", "route", null]);
});

test("routeOf reads the pages router too", async () => {
  const route = await inStep(() => next().routeOf("pages/blog/[slug].tsx"), app({ "pages/blog/[slug].tsx": C }));
  assert.deepEqual([route?.router, route?.path, route?.params], ["pages", "/blog/[slug]", ["slug"]]);
});

test("findRoutes lists both routers, app router first", async () => {
  const target = app({ "app/a/page.tsx": C, "pages/b.tsx": C });
  assert.deepEqual(await inStep(() => next().findRoutes(undefined, { kinds: ["page"] }).map((r) => r.path), target), ["/a", "/b"]);
});

test("a route's layouts are listed root first, through groups", async () => {
  const target = app({
    "app/layout.tsx": C,
    "app/(shop)/layout.tsx": C,
    "app/(shop)/cart/layout.tsx": C,
    "app/(shop)/cart/page.tsx": C,
    "app/blog/layout.tsx": C,
  });
  const layouts = await inStep(() => {
    const n = next();
    return n.layoutsOf(n.routeOf("app/(shop)/cart/page.tsx")!).map((l) => l.file);
  }, target);
  assert.deepEqual(layouts, ["app/layout.tsx", "app/(shop)/layout.tsx", "app/(shop)/cart/layout.tsx"]);
});

test("a route's loading boundaries are its segment files of that kind", async () => {
  const target = app({ "app/loading.tsx": C, "app/x/page.tsx": C, "app/y/loading.tsx": C });
  const files = await inStep(() => {
    const n = next();
    return n.segmentFilesOf(n.routeOf("app/x/page.tsx")!, "loading").map((l) => l.file);
  }, target);
  assert.deepEqual(files, ["app/loading.tsx"]);
});

test("a literal href resolves to the page that serves it", async () => {
  const target = app({ "app/blog/[slug]/page.tsx": C, "app/blog/new/page.tsx": C, "app/page.tsx": C });
  const file = await inStep(() => {
    const n = next();
    return n.routeForLink(parseFile("app/page.tsx").root(), "/blog/hello?x=1")?.file;
  }, target);
  assert.equal(file, "app/blog/[slug]/page.tsx");
});

test("interceptions count URL segments, skipping groups and slots, and replace params above them", async () => {
  const target = app({
    "app/(shop)/[tenant]/feed/@modal/(.)photo/[id]/page.js": C,
    "app/(shop)/[tenant]/feed/@modal/(..)video/[id]/page.jsx": C,
    "app/(shop)/[tenant]/feed/@modal/(...)home/page.tsx": C,
    "app/(shop)/[tenant]/feed/@modal/(..)(..)files/[...path]/page.tsx": C,
  });
  const routes = await inStep(() => {
    const n = next();
    return n.getAppRouterFiles(n.getAppRouterApp()).map((r) => [r.path, r.params, r.slot]);
  }, target);
  assert.deepEqual(routes, [
    ["/[tenant]/feed/photo/[id]", ["tenant", "id"], "modal"],
    ["/files/[...path]", ["path"], "modal"],
    ["/[tenant]/video/[id]", ["tenant", "id"], "modal"],
    ["/home", [], "modal"],
  ]);
});

test("only the App Router hides groups, slots and private folders; its escaped private prefix is public", async () => {
  const target = app({
    "app/page.tsx": C,
    "app/_private/page.tsx": C,
    "app/%5Fpublic/page.tsx": C,
    "src/app/ignored/page.tsx": C,
    "pages/api/(literal)/@literal/_literal/index.ts": "export default function handler(req, res) {}",
    "pages/api/files/[...path].ts": "export default function handler(req, res) {}",
    "pages/api/items/[item].ts": "export default function handler(req, res) {}",
    "pages/api/optional/[[...path]].ts": "export default function handler(req, res) {}",
  });
  const got = await inStep(() => {
    const n = next();
    const app = n.getAppRouterApp();
    return {
      app: n.getAppRouterFiles(app).map((r) => r.path).sort(),
      pages: n.getPagesApiRoutes(app).map((r) => r.path),
      link: n.routeForLink(parseFile("app/page.tsx").root(), "/_public")?.file ?? null,
    };
  }, target);
  assert.deepEqual(got, {
    app: ["/", "/_public"],
    pages: ["/api/(literal)/@literal/_literal", "/api/files/[...path]", "/api/items/[item]", "/api/optional/[[...path]]"],
    link: "app/%5Fpublic/page.tsx",
  });
});
