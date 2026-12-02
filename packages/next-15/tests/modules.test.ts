// What a module declares to Next.js: the request boundary.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

test("Next.js 15 reads middleware.ts as the request boundary", async () => {
  const target = app({ "middleware.ts": `export function middleware() {}\nexport const config = { matcher: "/admin/:path*" };`, "app/page.tsx": "" });
  assert.deepEqual(await inStep(() => {
    const m = next().middlewareOf("app/page.tsx")!;
    return [m.file, m.kind, m.matcher];
  }, target), ["middleware.ts", "middleware", ["/admin/:path*"]]);
});
