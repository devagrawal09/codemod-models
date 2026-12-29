import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { test } from "node:test";
import { fixtureApp, migrate } from "./harness.ts";
import { installDevPublicRange } from "../stand-ins/static-headers-dev.ts";
import { hiddenPublicFileResponse } from "../stand-ins/static-proxy-path.ts";
// @ts-expect-error Plain production fixture helper.
import { request, run, withBuiltServer } from "./tools/built-fixture.mjs";
// @ts-expect-error Plain offline fixture helper.
import { migrateWithOptionalOfflineModules, useInstalledModules } from "./tools/offline-paired-fixture.mjs";

test("hidden-file refusal never sends content and distinguishes Next dev/production status", async () => {
  for (const [dev, status] of [[true, 400], [false, 500]] as const) {
    const response = hiddenPublicFileResponse(dev);
    assert.equal(response.status, status);
    assert.equal(await response.text(), "");
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("stock generated config declares the server package imported by its dev range middleware", async () => {
  const written = await migrate({});
  assert.match(written["vite.config.ts"] ?? "", /installDevPublicRange\(nitro,/);
  assert.match(written["src/start/static-headers-dev.ts"] ?? "", /from "srvx\/static"/);
  assert.equal(JSON.parse(written["package.json"] ?? "{}").dependencies?.srvx, "1.0.8");
});

test("a dev range helper cannot overtake unknown request policy or custom public mounts", () => {
  const stock = () => ({ dev: true, publicAssets: [{ dir: "/fixture/public", baseURL: "/" }], devHandlers: [], baseURL: "/" });
  const cases = [
    [stock(), { headers: () => [] }],
    [stock(), { redirects: () => [] }],
    [stock(), { rewrites: () => [] }],
    [{ ...stock(), devProxy: { "/": "http://127.0.0.1:1" } }, {}],
    [{ ...stock(), routeRules: { "/x": { redirect: "/y" } } }, {}],
    [{ ...stock(), publicAssets: [{ dir: "/another/public", baseURL: "/" }] }, {}],
    [{ ...stock(), publicAssets: [] }, {}],
    [{ ...stock(), publicAssets: Array(1) }, {}],
    [{ ...stock(), dev: false }, {}],
  ] as const;
  for (const [options, config] of cases) {
    installDevPublicRange({ options } as never, "/fixture/public", config);
    assert.deepEqual(options.devHandlers, []);
  }
});

test("range middleware does not claim Nitro internal paths, hidden files or Vite queries", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dev-range-path-"));
  try {
    const publicDir = join(dir, "real", "public");
    for (const path of ["_nitro/tasks/fixture.txt", ".fixture.txt", "file.txt"]) {
      mkdirSync(dirname(join(publicDir, path)), { recursive: true });
      writeFileSync(join(publicDir, path), "synthetic bytes");
    }
    symlinkSync(join(dir, "real"), join(dir, "alias"), "dir");
    symlinkSync(join(publicDir, "file.txt"), join(publicDir, "link.txt"));
    const mount = join(dir, "alias", "public");
    const options = { dev: true, publicAssets: [{ dir: publicDir, baseURL: "/" }], devHandlers: [] as { route: string; handler: (event: { req: Request }) => Promise<Response | undefined> }[], baseURL: "/" };
    installDevPublicRange({ options } as never, mount, {});
    assert.equal(options.devHandlers.length, 1);
    assert.equal(options.devHandlers[0]?.route, "");
    for (const path of ["/_nitro/tasks/fixture.txt", "/.fixture.txt", "/file.txt?url", "/link.txt"]) {
      const result = await options.devHandlers[0]!.handler({
        req: new Request("http://127.0.0.1" + path, { headers: { range: "bytes=0-2" } }),
      });
      assert.equal(result, undefined, path);
    }
    const response = await options.devHandlers[0]!.handler({
      req: new Request("http://127.0.0.1/file.txt", { headers: { range: "bytes=0-2" } }),
    });
    assert.equal(response?.status, 206);
    assert.equal(await response?.text(), "syn");
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test("cold Next and Vite dev agree on hidden files and bytes Range on a public text file", {
  skip: !process.env.NEXT_TO_START_HTTP, timeout: 900_000,
}, async () => {
  const scratch = mkdtempSync(join(tmpdir(), "next-dev-public-"));
  const fixture = (side: "next" | "start", proxy: boolean) => {
    const dir = join(scratch, side + String(proxy));
    const sources = fixtureApp({
      "public/.fixture-hidden": "private dummy bytes",
      "public/.well-known/probe.txt": "public dot directory",
      "public/probe.txt": "abcdefghij",
      ...(proxy ? { "public/guarded.txt": "guarded dummy bytes", "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/guarded.txt") return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}
export const config = { matcher: "/:path*" };` } : {}),
    });
    for (const [path, source] of Object.entries(sources)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), source);
    }
    const installed = useInstalledModules(dir, side);
    if (side === "start") migrateWithOptionalOfflineModules(dir, installed);
    if (!installed) run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    return dir;
  };
  const probe = async (dir: string, framework: string, proxy: boolean) => {
    const start = performance.now();
    return withBuiltServer(dir, { framework }, async (origin: string) => {
      const hidden = await request(origin, "/.fixture-hidden");
      assert.doesNotMatch(hidden.body, /private dummy bytes/);
      const text = await request(origin, "/probe.txt", { headers: { range: "bytes=2-5" } });
      const wellKnown = await request(origin, "/.well-known/probe.txt");
      if (proxy) {
        const guarded = await request(origin, "/guarded.txt", { headers: { range: "bytes=0-2" } });
        assert.equal(guarded.status, 307);
        assert.equal(new URL(guarded.headers.location!, origin).pathname, "/login");
        assert.doesNotMatch(guarded.body, /guarded dummy bytes/);
      }
      console.error(framework + " dev first three probes: " + Math.round(performance.now() - start) + " ms");
      return [hidden.status, text.status, text.body, text.headers["content-range"], wellKnown.status, wellKnown.body];
    });
  };
  try {
    for (const proxy of [false, true]) {
      const nextDir = fixture("next", proxy);
      const next = await probe(nextDir, "next-dev", proxy);
      rmSync(nextDir, { force: true, recursive: true });
      assert.deepEqual(next, [400, 206, "cdef", "bytes 2-5/10", 200, "public dot directory"]);
      const startDir = fixture("start", proxy);
      const start = await probe(startDir, "dev", proxy);
      rmSync(startDir, { force: true, recursive: true });
      assert.deepEqual(start, next);
    }
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
});
