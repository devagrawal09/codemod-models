// What a module declares to Next.js: actions, handlers, data, metadata, request APIs, navigation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

/** Runs a query on one file of a one-file app; `fn` gets `{ n, root }`. */
function onFile(path: string, text: string, extra: Record<string, string> = {}) {
  return app({ [path]: text, ...extra });
}

test("every export of a \"use server\" file is a server action", async () => {
  const target = onFile("app/actions.ts", `"use server";\nexport async function save() {}\nexport const remove = async () => {};`);
  assert.deepEqual(await inStep(() => next().findServerActions(parseFile("app/actions.ts").root()).map((a) => `${a.declared}:${a.name}`), target), ["module:save", "module:remove"]);
});

test("a body directive on a module's exported action is redundant, not an inline action", async () => {
  const target = onFile("app/actions.ts", `"use server";
async function save() {
  "use server";
  const helper = async () => { "use server"; };
  return helper();
}
export { save as send };
export const remove = async () => { "use server"; };
`);
  const found = await inStep(() => next().findServerActions(parseFile("app/actions.ts").root()).map((a) => `${a.declared}:${a.name}`), target);
  assert.deepEqual(found, ["module:send", "module:remove", "inline:helper"]);
});

test("a function with its own \"use server\" is an inline server action", async () => {
  const target = onFile("app/page.tsx", `export default function Page() {\n  async function save() { "use server"; }\n  return <form action={save} />;\n}`);
  assert.deepEqual(await inStep(() => next().findServerActions(parseFile("app/page.tsx").root()).map((a) => `${a.declared}:${a.name}`), target), ["inline:save"]);
});

test("a route.ts's handlers are its HTTP method exports", async () => {
  const target = onFile("app/api/users/route.ts", `export async function GET() {}\nexport const POST = async () => {};\nexport function helper() {}`);
  assert.deepEqual(await inStep(() => next().findRouteHandlers(parseFile("app/api/users/route.ts").root()).map((h) => h.method), target), ["GET", "POST"]);
});

test("a pages API route's handler is its default export, for every method", async () => {
  const target = onFile("pages/api/users.ts", `export default function handler(req, res) {}`);
  assert.deepEqual(await inStep(() => next().findRouteHandlers(parseFile("pages/api/users.ts").root()).map((h) => h.method), target), ["*"]);
});

test("data fetching covers the pages functions and getInitialProps", async () => {
  const target = onFile("pages/p.tsx", `export default function P() {}\nexport async function getServerSideProps() { return { props: {} } }\nP.getInitialProps = async () => ({});`);
  assert.deepEqual(await inStep(() => next().findDataFetching(parseFile("pages/p.tsx").root()).map((d) => d.kind), target), ["getServerSideProps", "getInitialProps"]);
});

test("metadata exports are found by name", async () => {
  const target = onFile("app/page.tsx", `export const metadata = { title: "x" };\nexport async function generateViewport() { return {} }\nexport default function P() {}`);
  assert.deepEqual(await inStep(() => next().findMetadata(parseFile("app/page.tsx").root()).map((m) => m.kind), target), ["metadata", "generateViewport"]);
});

test("segment config exports carry their literal values", async () => {
  const target = onFile("app/page.tsx", `export const dynamic = "force-dynamic";\nexport const revalidate = 60;\nexport default function P() {}`);
  assert.deepEqual(await inStep(() => next().findSegmentConfig(parseFile("app/page.tsx").root()).map((c) => [c.key, c.value]), target), [["dynamic", "force-dynamic"], ["revalidate", 60]]);
});

test("request API calls are found through aliases and say how they are used", async () => {
  const target = onFile("app/page.tsx", `import { cookies as c, headers } from "next/headers";\nexport default async function P() { const a = await c(); const b = headers(); }`);
  assert.deepEqual(await inStep(() => next().findRequestApis(parseFile("app/page.tsx").root()).map((u) => `${u.api}:${u.access}`), target), ["cookies:awaited", "headers:read"]);
});

test("a page's params reads are request API uses", async () => {
  const target = onFile("app/[id]/page.tsx", `export default function P({ params }) { return params.id }`);
  assert.deepEqual(await inStep(() => next().findRequestApis(parseFile("app/[id]/page.tsx").root()).map((u) => `${u.api}:${u.access}`), target), ["params:read"]);
});

test("a route handler's params are its second argument's", async () => {
  const target = onFile("app/[id]/route.ts", `export async function GET(req, ctx) { const { id } = await ctx.params; }`);
  assert.deepEqual(await inStep(() => next().findRequestApis(parseFile("app/[id]/route.ts").root()).map((u) => `${u.api}:${u.access}`), target), ["params:awaited"]);
});

test("params awaited through Promise.all count as awaited", async () => {
  const target = onFile("app/[id]/page.tsx", `export default async function P({ params, searchParams }) { const [p, s] = await Promise.all([params, searchParams]); }`);
  assert.deepEqual(await inStep(() => next().findRequestApis(parseFile("app/[id]/page.tsx").root()).map((u) => u.access), target), ["awaited", "awaited"]);
});

test("params handed to another function are passed, not read", async () => {
  const target = onFile("app/[id]/page.tsx", `export default function P({ params }) { return <Post params={params} />; }`);
  assert.deepEqual(await inStep(() => next().findRequestApis(parseFile("app/[id]/page.tsx").root()).map((u) => u.access), target), ["passed"]);
});

test("a cookies() not imported from next/headers is not a request API", async () => {
  const target = onFile("app/page.tsx", `import { cookies } from "./cookies";\nexport default function P() { cookies(); }`, { "app/cookies.ts": "export function cookies() {}" });
  assert.deepEqual(await inStep(() => next().findRequestApis(parseFile("app/page.tsx").root()).length, target), 0);
});

test("navigations cover Link, router.push, redirect and NextResponse.redirect", async () => {
  const target = onFile("app/page.tsx", [
    `import Link from "next/link";`,
    `import { useRouter, redirect } from "next/navigation";`,
    `import { NextResponse } from "next/server";`,
    `export default function P() {`,
    `  const router = useRouter();`,
    `  router.push("/a");`,
    `  redirect(\`/b\`);`,
    `  NextResponse.redirect(new URL("/c", "http://x"));`,
    `  return <Link href={{ pathname: "/d" }}>d</Link>;`,
    `}`,
  ].join("\n"));
  const found = await inStep(() => next().findNavigations(parseFile("app/page.tsx").root()).map((n) => `${n.kind} ${n.href}`).sort(), target);
  assert.deepEqual(found, ["link /d", "push /a", "redirect /b", "responseRedirect /c"]);
});

test("navigations are read in .ts files, which have no JSX", async () => {
  const target = onFile("app/actions.ts", `"use server";\nimport { redirect } from "next/navigation";\nexport async function go() { redirect("/done"); }`);
  assert.deepEqual(await inStep(() => next().findNavigations(parseFile("app/actions.ts").root()).map((n) => n.href), target), ["/done"]);
});

test("a push on something that isn't Next's router is not a navigation", async () => {
  const target = onFile("app/page.tsx", `export default function P() { const list = []; list.push("/a"); }`);
  assert.equal(await inStep(() => next().findNavigations(parseFile("app/page.tsx").root()).length, target), 0);
});

test("nextImportOf follows a namespace import", async () => {
  const target = onFile("app/page.tsx", `import * as h from "next/headers";\nexport default async function P() { await h.cookies(); }`);
  const found = await inStep(() => {
    const call = parseFile("app/page.tsx").root().find({ rule: { kind: "call_expression" } })!;
    return next().nextImportOf(call.field("function")!);
  }, target);
  assert.deepEqual(found, { module: "next/headers", imported: "cookies" });
});

test("unresolved Next bindings and router receivers are flagged, not known absent", async () => {
  const target = onFile("app/page.tsx", `import { hook, router } from "opaque-package";
hook();
router.push("/photo");`);
  const result = await inStep(() => {
    const n = next();
    const root = parseFile("app/page.tsx").root();
    const callee = root.find("hook()")!.field("function")!;
    const receiver = root.find("router.push($URL)")!.field("function")!.field("object")!;
    const flagged: any[] = [];
    return [n.nextImportOf(callee), n.routerModule(receiver), n.findNavigations(root, { flagged }), flagged];
  }, target);
  const router = { kind: "unknown", file: "app/page.tsx", line: 3, why: "cannot resolve the origin of router" };
  assert.deepEqual(result, [
    { kind: "unknown", file: "app/page.tsx", line: 2, why: "cannot resolve the origin of hook" },
    router, [], [router],
  ]);
});

test("a bare Next model import reads a cross-file router binding (engine 2.2)", async () => {
  const target = onFile("app/page.tsx", `import { router } from "./router";\nrouter.push("/photo");`, {
    "app/router.tsx": `import { useRouter } from "next/navigation";\nexport const router = useRouter();`,
  });
  const probe = () => {
    const root = parseFile("app/page.tsx").root();
    const use = root.find("router.push($URL)")!.field("function")!.field("object")!;
    return next().routerModule(use);
  };
  const expected = "next/navigation";
  const result = await inStep(probe, target, {}, true);
  assert.deepEqual(result, expected);
});

test("Next.js 16 reads proxy.ts as the request boundary", async () => {
  const target = app({ "proxy.ts": `export function proxy() {}\nexport const config = { matcher: ["/admin/:path*"] };`, "app/page.tsx": "" });
  assert.deepEqual(await inStep(() => {
    const m = next().middlewareOf("app/page.tsx")!;
    return [m.kind, m.matcher];
  }, target), ["proxy", ["/admin/:path*"]]);
});

test("entry point rules make pages and route handlers entry points", async () => {
  const target = app({
    "app/page.tsx": `export default function Page() {}`,
    "app/api/route.ts": `export function GET() {}`,
  });
  const kinds = await inStep(() => {
    const rules = next().getEntryPointRules();
    const page = parseFile("app/page.tsx").root().find({ rule: { kind: "function_declaration" } })!;
    const get = parseFile("app/api/route.ts").root().find({ rule: { kind: "function_declaration" } })!;
    return [page, get].map((fn) => (entryPoints("tsx", { rules }).get(fn) ?? []).map((e) => e.kind));
  }, target);
  assert.deepEqual(kinds, [["next:component"], ["next:route-handler"]]);
});
