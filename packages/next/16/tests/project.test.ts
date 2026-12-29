// Which app a file is in, and which Next.js major it runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, errorOf, inStep } from "./harness.ts";

const page = { "app/page.tsx": "export default function Page() { return null }" };

test("proxy rewrite sites follow the NextResponse binding, not unrelated helpers", async () => {
  const target = app({ ...page, "proxy.ts": `import { NextResponse as Reply } from "next/server";
export function proxy(request) {
  const helper = { rewrite: () => request };
  helper.rewrite();
  return Reply.rewrite(request.nextUrl);
}` });
  assert.deepEqual(await inStep(() => next().getProxyModule("proxy.ts").rewriteLines, target), [5]);
});

test("without a lockfile, the major is the lowest the range allows", async () => {
  assert.equal(await inStep(() => next().appOf("app/page.tsx").major, app(page, "^16.1.0")), 16);
});

test("a file on another major throws, naming the file, the declared range and checkVersion", async () => {
  assert.match(await errorOf(() => next().appOf("app/page.tsx"), app(page, "^15.0.0")), /app\/page\.tsx: package\.json declares next \^15\.0\.0 .*next\(\{ checkVersion: false \}\)/);
});

test("next() rejects options it doesn't take", async () => {
  assert.match(await errorOf(() => next({ verison: false } as any), app(page)), /unknown option verison/);
});

test("a file belongs to the nearest package that declares next", async () => {
  const target = {
    "package.json": JSON.stringify({ name: "root", private: true, workspaces: ["apps/*"] }),
    "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { next: "^16.0.0" } }),
    "apps/web/src/app/page.tsx": "export default function Page() {}",
  };
  assert.deepEqual(await inStep(() => {
    const { dir, appDir } = next().appOf("apps/web/src/app/page.tsx");
    return { dir, appDir };
  }, target), { dir: "apps/web", appDir: "apps/web/src/app" });
});
test("proxy and instrumentation use Next's app directory level and configured extensions", async () => {
  const target = app({
    "src/app/page.js": "export default function Page() {}",
    "next.config.mjs": `export default { pageExtensions: ['js', 'tsx'] }`,
    "proxy.js": "",
    "src/proxy.tsx": "",
    "src/instrumentation.ts": "",
    "src/instrumentation.js": "",
  });
  assert.deepEqual(await inStep(() => {
    const n = next();
    const a = n.getAppRouterApp();
    return [n.getProxyFile(a), n.getInstrumentationFile(a)];
  }, target), ["src/proxy.tsx", "src/instrumentation.js"]);
});

test("app and pages routers can't split between the package root and src", async () => {
  assert.match(await errorOf(() => next().getAppRouterApp(), app({
    "app/page.tsx": "",
    "src/pages/api/index.ts": "",
  })), /requires app and pages directories at the same level/);
});

test("competing convention files report candidates without aborting route inventory", async () => {
  const target = app({ ...page, "proxy.ts": "", "middleware.ts": "", "instrumentation.ts": "", "instrumentation.js": "" });
  const found = await inStep(() => {
    const n = next();
    const a = n.getAppRouterApp();
    return [n.getProxyFile(a), n.getInstrumentationFile(a), n.getAppRouterFiles(a).map(r => r.file)];
  }, target);
  assert.deepEqual(found, [
    { kind: "unknown", file: "proxy.ts", line: 1, why: "Next.js only allows one request boundary", candidates: ["proxy.ts", "middleware.ts"] },
    { kind: "unknown", file: "instrumentation.ts", line: 1, why: "multiple instrumentation files; cannot select one", candidates: ["instrumentation.ts", "instrumentation.js"] },
    ["app/page.tsx"],
  ]);
});
