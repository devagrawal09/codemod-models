import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

test("route module facts follow explicit aliases and unambiguous star re-exports", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.routeModules(n.appRouterApp());
  }, app({
    "app/page.tsx": `export { Home as default } from "./home.tsx";
export { meta as metadata, view as viewport } from "./home.tsx";
export { generateStaticParams } from "./static";
export const dynamic = "force-static", revalidate = 30, maxDuration = 2 * 30;
export function ignored() { const runtime = "edge"; }`,
    "app/home.tsx": `import { redirect } from "next/navigation";
export async function Home({ params, searchParams: query }) { return <div />; }
export const meta = { title: "Home" };
export const view = { width: "device-width" };`,
    "app/static.ts": `export function generateStaticParams() { return []; }`,
    "app/api/items/[id]/route.ts": `const $get = (req: Request, context: object) => Response.json({});
export { $get as GET };
export { send as POST, DELETE, OPTIONS } from "./methods";
export * from "./barrel";
export const runtime = "edge", fetchCache = "force-no-store";`,
    "app/api/items/[id]/methods.ts": `export default function notForwarded() {}
export function send(req: Request) { return Response.json({}); }
export const DELETE = () => new Response(null);
export const OPTIONS = ((request: Request) => new Response(null)) satisfies Function;
export type PUT = never;`,
    "app/api/items/[id]/barrel.ts": `export * from "./other";`,
    "app/api/items/[id]/other.ts": `export const PUT = req => new Response(null);
export function PATCH(req: Request, ctx: object) { return new Response(null); }
export function HEAD() { return new Response(null); }`,
    "app/(docs)/layout.tsx": `const Layout = ({ children }) => children;
export { Layout as default };
export { titles as generateMetadata, viewport as generateViewport } from "./meta";`,
    "app/(docs)/meta.ts": `export function titles() { return {}; }
export const viewport = () => ({});`,
  }));
  const page = got["app/page.tsx"]!;
  assert.equal(page.hasDefault, true);
  assert.equal(page.guards, true);
  assert.equal(page.component.async, true);
  assert.deepEqual(page.component.props, ["params", "searchParams"]);
  assert.equal(page.metadata, "value");
  assert.equal(page.viewport, "value");
  assert.equal(page.generateStaticParams, true);
  assert.deepEqual(page.segmentConfig, {
    dynamic: { kind: "literal", value: "force-static" },
    revalidate: { kind: "literal", value: 30 },
    maxDuration: { kind: "unknown" },
  });
  assert.deepEqual(page.unknownExports, []);
  const api = got["app/api/items/[id]/route.ts"]!;
  assert.equal(api.hasDefault, false);
  assert.deepEqual(Object.fromEntries(api.handlers.map(h => [h.method, h.arity])),
    { GET: 2, POST: 1, DELETE: 0, OPTIONS: 1, PUT: 1, PATCH: 2, HEAD: 0 });
  assert.deepEqual(api.segmentConfig, {
    runtime: { kind: "literal", value: "edge" },
    fetchCache: { kind: "literal", value: "force-no-store" },
  });
  const layout = got["app/(docs)/layout.tsx"]!;
  assert.equal(layout.metadata, "function");
  assert.equal(layout.viewport, "function");
  assert.deepEqual(layout.component.props, ["children"]);
});

test("unresolved, cyclic and ambiguous exports never invent route handlers", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.routeModules(n.appRouterApp());
  }, app({
    "app/page.tsx": `export { default } from "./loop";`,
    "app/loop.tsx": `export { default } from "./page";`,
    "app/api/route.ts": `export * from "./a";\nexport * from "./b";\nexport * from "uninstalled";`,
    "app/api/a.ts": "export const GET = () => {};\nexport * from './b';",
    "app/api/b.ts": "export const GET = () => {};",
  }));
  assert.equal(got["app/page.tsx"]!.component.kind, "reexport");
  assert.ok(got["app/page.tsx"]!.unknownExports.some(flag => flag.file.endsWith("loop.tsx")));
  assert.deepEqual(got["app/api/route.ts"]!.handlers, []);
  assert.deepEqual(got["app/api/route.ts"]!.unknownExports.map(f => f.line), [2, 3]);
});

test("a configured MDX page is a route but its compiled exports are unknown", async () => {
  const got = await inStep(() => {
    const n = next();
    return n.routeModules(n.appRouterApp());
  }, app({
    "next.config.mjs": `export default { pageExtensions: ["js", "ts", "tsx", "mdx"] };`,
    "app/page.mdx": "# Home\n",
  }));
  assert.match(got["app/page.mdx"]!.unknownExports[0]!.why, /compiler output is unknown/);
});
