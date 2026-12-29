import assert from "node:assert/strict";
import { test } from "node:test";
import { wrapStaticHandler } from "../stand-ins/static-handler.ts";
import { applyStaticHeaders } from "../stand-ins/next/request.ts";
import { fixtureApp, migrate, runFixture } from "./harness.ts";

const profile = "next-send-html-js";

const manifest = "node_modules/next/package.json";
const probeStep = "Read the selected app's installed Next public-file MIME profile";

test("even a known Next release does not enable static MIME without the installed backend", async () => {
  for (const files of [{ [manifest]: JSON.stringify({ name: "next", version: "16.4.6" }) }, {}]) {
    const result = await migrate(files);
    assert.doesNotMatch(result["src/start/static-headers-entry.ts"] ?? "", /next-send-html-js/);
  }
});

test("the verified model MIME profile is sent to the appropriate static boundary", async () => {
  const given = { [probeStep]: { stdout: profile + "\n", stderr: "", exitCode: 0 } };
  for (const proxy of [false, true]) {
    const files = proxy ? { "proxy.ts": `import { NextResponse } from "next/server";
export function proxy() { return NextResponse.next(); }
export const config = { matcher: "/sw.js" };` } : {};
    const result = await runFixture(fixtureApp(files), { given: given as never });
    assert.equal(result.status, "succeeded", result.error);
    const out = proxy ? "src/start/static-proxy-entry.ts" : "src/start/static-headers-entry.ts";
    assert.match(result.changes[out] ?? "", /filesServedElsewhere, "next-send-html-js"\);/);
  }
});

test("static MIME touches only successful owned responses with a proved profile", async () => {
  const run = async (contentType: string, options: {
    status?: number; explicit?: boolean; rule?: string; unknown?: boolean; range?: string; fallthrough?: boolean; path?: string;
  } = {}) => {
    const headers = new Headers();
    if (options.explicit) headers.set("content-type", contentType);
    const event = {
      req: new Request("http://localhost" + (options.path ?? (contentType.startsWith("text/html") ? "/offline.html" : "/sw.js")), options.range ? { headers: { range: options.range } } : undefined),
      res: { status: options.status ?? 200, headers },
    };
    const wrapped = wrapStaticHandler(({res}) => {
      if (options.fallthrough) return undefined;
      if (!options.explicit) res.headers.set("content-type", contentType);
      return Uint8Array.of(1,2,3,4);
    }, () => new Headers(options.rule ? { "content-type": options.rule } : undefined), applyStaticHeaders, undefined, undefined, options.unknown ? undefined : profile, "/assets/");
    return { answer: await wrapped(event), event, headers };
  };
  const mime = (headers: Headers) => headers.get("content-type");
  assert.equal(mime((await run("text/html; charset=utf-8")).headers), "text/html; charset=UTF-8");
  assert.equal(mime((await run("text/javascript; charset=utf-8")).headers), "application/javascript; charset=UTF-8");
  const partial = await run("text/javascript; charset=utf-8", { range: "bytes=1-2" });
  assert.equal(mime(partial.headers), "application/javascript; charset=UTF-8");
  assert.equal(partial.event.res.status, 206);
  assert.deepEqual(partial.answer, Uint8Array.of(2,3));
  assert.equal(mime((await run("text/html; charset=utf-8", { explicit: true })).headers), "text/html; charset=utf-8");
  assert.equal(mime((await run("text/html; charset=utf-8", { rule: "text/custom" })).headers), "text/custom");
  assert.equal(mime((await run("text/html; charset=utf-8", { status: 404 })).headers), "text/html; charset=utf-8");
  assert.equal(mime((await run("text/html; charset=utf-8", { status: 304 })).headers), "text/html; charset=utf-8");
  assert.equal(mime((await run("text/html; charset=utf-8", { unknown: true })).headers), "text/html; charset=utf-8");
  assert.equal(mime((await run("text/javascript; charset=utf-8", { path: "/data.cjs" })).headers), "text/javascript; charset=utf-8");
  assert.equal(mime((await run("text/javascript; charset=utf-8", { path: "/assets/entry.js" })).headers), "text/javascript; charset=utf-8");
  assert.equal(mime((await run("text/css; charset=utf-8")).headers), "text/css; charset=utf-8");
  assert.equal((await run("text/html; charset=utf-8", { fallthrough: true })).headers.has("content-type"), false);
});
