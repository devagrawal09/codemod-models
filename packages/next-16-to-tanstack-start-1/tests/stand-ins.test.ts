// The stand-in modules the model writes into an app, run as the app runs them.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";

// The stand-ins import each other without extensions, as the app's bundler allows.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.tsx?$/.test(specifier)) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const { DEFAULT_VIEWPORT, metadataToHead, routeHead } = await import("../stand-ins/metadata.ts");
const { after, appRouteResponse, connection, NextResponse, NextRequest } = await import("../stand-ins/next/server.ts");
const { basePathSlashLocation, compileSource, runNextPipeline, proxyCoversPath, continuePublicRequest, isPublicContinuation } = await import("../stand-ins/next/request.ts");
const { devPublicPath, hiddenPublicPath, hiddenPublicFile, hiddenPublicFileResponse } = await import("../stand-ins/static-proxy-path.ts");
const { nextParams } = await import("../stand-ins/next/route-params.ts");

test("a rewritten document carries its page and nonce together through a single proxy pass", async () => {
  const policy = "script-src 'nonce-source' 'strict-dynamic'";
  for (const basePath of ["", "/shop"]) {
    const calls: string[] = [];
    const request = new Request(`https://example.com${basePath}/catalog`, { headers: { accept: "text/html" } });
    const result = await runNextPipeline(request, {
      config: { basePath },
      configPageRouter: async () => testRouter({ __root__: "/", "/products/": "/products/" }),
      proxy: req => {
        calls.push(req.nextUrl.pathname);
        const response = NextResponse.rewrite(new URL(`${basePath}/products?sort=internal`, req.url), {
          request: { headers: new Headers({ "content-security-policy": policy }) },
        });
        response.headers.set("content-security-policy", policy);
        return response;
      },
    }, (_request, _mount, page) => Response.json(page));
    assert.deepEqual(calls, ["/catalog"]);
    assert.deepEqual(await result.json(), { nonce: "source", rewrittenPage: `${basePath}/products`, verifiedSearch: "?sort=internal" });
    assert.equal(result.headers.get("content-security-policy"), policy);
  }
});

test("only matching forwarded and returned proxy policies authorize an SSR nonce", async () => {
  const header = "content-security-policy";
  const policy = (nonce: string) => `default-src 'self'; script-src 'nonce-${nonce}' 'strict-dynamic'`;
  async function probe(forwarded?: string, returned?: string) {
    let observed: string | undefined;
    const response = await runNextPipeline(new Request("https://example.com/", { headers: { [header]: policy("client") } }), {
      config: {},
      proxy: () => {
        const request = forwarded ? { headers: new Headers({ [header]: forwarded }) } : undefined;
        const result = NextResponse.next(request ? { request } : {});
        if (returned) result.headers.set(header, returned);
        return result;
      },
    }, (_request, _mount, { nonce }) => {
      observed = nonce;
      return new Response();
    });
    assert.equal(response.headers.get(header), returned ?? null);
    return observed;
  }
  assert.deepEqual(await Promise.all(["YWJjZA==", "second-one"].map(n => probe(policy(n), policy(n)))), ["YWJjZA==", "second-one"]);
  assert.equal(await probe("default-src 'nonce-first'", "default-src 'nonce-first'"), "first");
  for (const invalid of ["default-src 'nonce-first'; script-src 'self'", "style-src 'nonce-only'", policy('bad"value'), policy("a,b")]) {
    assert.equal(await probe(invalid, invalid), undefined);
  }
  assert.equal(await probe(undefined, policy("client")), undefined);
  assert.equal(await probe(policy("request"), policy("response")), undefined);
  assert.equal(await probe(policy("request")), undefined);
  assert.equal(await probe(), undefined);
});

test("connection uses Start's request across rendering, after callbacks and detached work", async () => {
  const { createServerEntry, getRequest } = await import("@tanstack/react-start/server");
  await assert.rejects(connection(), /No StartEvent/);
  // The pipeline itself must not create a request context when run outside Start.
  await runNextPipeline(new Request("https://example.com/"), { config: {} }, async () => {
    await assert.rejects(connection(), /No StartEvent/);
    return new Response();
  });
  const detached: Promise<void>[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let both!: () => void;
  const overlap = new Promise<void>(resolve => { both = resolve; });
  let arrived = 0;
  const entry = createServerEntry({
    async fetch(request) {
      await connection(); // Rendering and the proxy run in the same Start entry.
      return runNextPipeline(request, { config: {} }, () => appRouteResponse(async () => {
        await connection();
        let finish!: (value: Request) => void;
        let fail!: (error: unknown) => void;
        const observed = new Promise<Request>((resolve, reject) => { finish = resolve; fail = reject; });
        after(async () => {
          if (++arrived === 2) both();
          await overlap;
          try { await connection(); finish(getRequest()); }
          catch (error) { fail(error); }
        });
        assert.equal(await observed, request);
        detached.push(gate.then(async () => {
          await connection();
          assert.equal(getRequest(), request);
        }));
        return Response.json({ marker: new URL(request.url).searchParams.get("marker") });
      }));
    },
  });
  const responses = await Promise.all(["one", "two"].map(marker => entry.fetch(new Request(`https://example.com/?marker=${marker}`))));
  assert.deepEqual(await Promise.all(responses.map(response => response.json())), [{ marker: "one" }, { marker: "two" }]);
  release();
  await Promise.all(detached);
  await assert.rejects(connection(), /No StartEvent/);
});

test("NextRequest retains the removed page and ua getters as runtime errors", () => {
  const request = new NextRequest("https://example.invalid/help");
  assert.equal(request.nextUrl.pathname, "/help");
  assert.throws(() => request.page, /page has been removed/);
  assert.throws(() => request.ua, /ua has been removed/);
});

test("route params: pages get each item encoded and handlers and metadata get it decoded, split on the path's own slashes, as Next.js 16.2", () => {
  // TanStack's params for a path (router-core's extractParams): decodeURIComponent per segment, the splat as one string.
  const router = (path: string, index: number, splat: boolean) => {
    const parts = path.slice(1).split("/");
    return splat ? { _splat: decodeURIComponent(parts.slice(index).join("/")) } : { slug: decodeURIComponent(parts[index] ?? "") };
  };
  const one = [["slug", "param", 1]] as const;
  const many = [["parts", "splat", 1]] as const;
  const rows: [path: string, page: string, handler: string][] = [
    ["/one/..%2Fadmin", "..%2Fadmin", "../admin"],
    ["/one/%2F", "%2F", "/"],
    ["/one/%5C", "%5C", "\\"],
    ["/one/%252F", "%252F", "%2F"],
    ["/one/..%2F..", "..%2F..", "../.."],
    ["/one/%00", "%00", "\u0000"],
    ["/one/%20", "%20", " "],
    ["/one/+", "%2B", "+"],
    ["/one/%C3%A9", "%C3%A9", "é"],
    ["/one/é", "%C3%A9", "é"],
    ["/one/:", "%3A", ":"],
    ["/one/;", "%3B", ";"],
  ];
  for (const [path, page, handler] of rows) {
    const params = router(path, 1, false);
    assert.deepEqual(nextParams(params, path, one, "page"), { slug: page }, path);
    assert.deepEqual(nextParams(params, path, one, "handler"), { slug: handler }, path);
    // generateMetadata and generateViewport get the decoded item too (measured on Next.js 16.2).
    assert.deepEqual(nextParams(params, path, one, "metadata"), { slug: handler }, path);
    // Without the path (or with another match's), the router's own value, encoded for a page: never a "/" in one segment.
    assert.deepEqual(nextParams(params, undefined, one, "page"), { slug: page }, path);
    assert.deepEqual(nextParams(params, "/one/other", one, "page"), { slug: page }, path);
  }
  assert.deepEqual(nextParams(router("/many/a%2Fb/c", 1, true), "/many/a%2Fb/c", many, "page"), { parts: ["a%2Fb", "c"] });
  assert.deepEqual(nextParams(router("/many/a%2Fb/c", 1, true), "/many/a%2Fb/c", many, "handler"), { parts: ["a/b", "c"] });
  assert.deepEqual(nextParams(router("/many/..%2F../tail", 1, true), "/many/..%2F../tail", many, "handler"), { parts: ["../..", "tail"] });
  // A path that isn't this match's (its items decode to other params) is ignored: the splat splits on its slashes.
  assert.deepEqual(nextParams({ _splat: "a/b/c" }, "/many/x%2Fy", many, "page"), { parts: ["a", "b", "c"] });
  assert.deepEqual(nextParams({ _splat: "a/b/c" }, "/many/a%2Fb%2Fc", many, "page"), { parts: ["a%2Fb%2Fc"] });
  assert.deepEqual(nextParams({}, "/optional", [["parts", "optionalSplat", 1]], "page"), { parts: undefined });
  assert.deepEqual(nextParams({}, "/optional", [["parts", "none", -1]], "handler"), { parts: undefined });
  // A broken escape in the path: the router's value.
  assert.deepEqual(nextParams({ slug: "x" }, "/one/%E0", one, "page"), { slug: "x" });
});

test("dev public paths keep exact filesystem spelling and identify a directory index", () => {
  const dir = mkdtempSync(join(tmpdir(), "dev-public-path-"));
  try {
    mkdirSync(join(dir, "Docs"));
    const index = join(dir, "Docs/index.html");
    writeFileSync(index, "docs");
    for (const path of ["/preview/Docs", "/preview/Docs/"]) {
      assert.deepEqual(devPublicPath(dir, "/preview", path), { path: "/preview/Docs", file: "/preview/Docs/index.html" });
    }
    assert.equal(devPublicPath(dir, "/preview", "//preview/Docs/index.html"), "noncanonical");
    assert.equal(devPublicPath(dir, "/preview", "/preview/Docs//index.html"), "noncanonical");
    assert.notEqual(typeof devPublicPath(dir, "/preview", "/preview/docs/index.html"), "object");
    assert.equal(devPublicPath(dir, "/preview", "/Docs/index.html"), undefined);
    rmSync(index);
    assert.equal(devPublicPath(dir, "/preview", "/preview/Docs"), undefined);
    writeFileSync(join(dir, "Docs/index"), "extensionless");
    assert.equal(devPublicPath(dir, "/preview", "/preview/Docs"), "noncanonical");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the static candidate scan uses the page proxy's matcher without request conditions", async () => {
  const pipeline = {
    config: { basePath: "/mount" },
    matcher: { source: "/reports/:path*", has: [{ type: "header" as const, key: "x-fixture" }] },
    proxy: (req: { nextUrl: { pathname: string; href: string; basePath: string } }) =>
      Response.json([req.nextUrl.pathname, req.nextUrl.href, req.nextUrl.basePath]),
  };
  const url = "https://example.com/mount/reports/sample.txt";
  const pathname = new URL(url).pathname;
  assert.equal(proxyCoversPath(pipeline, pathname), true);
  assert.equal(proxyCoversPath(pipeline, "/reports/sample.txt"), false);
  assert.equal(proxyCoversPath(pipeline, pathname, new Request(url)), false);
  const matched = new Request(url, { headers: { "x-fixture": "1" } });
  assert.deepEqual(await (await runNextPipeline(matched, pipeline, () => new Response(null, { status: 204 }))).json(),
    ["/reports/sample.txt", url, "/mount"]);
});

// An object matcher's has and missing read the request as Next.js's middleware matcher does (matchHas): proxy.ts
// runs on a request they match, and not on one they don't.
test("an object matcher { source, has, missing } runs proxy.ts on a matching request only", async () => {
  let calls = 0;
  const pipeline = {
    config: {},
    matcher: [{ source: "/admin/:path*", has: [{ type: "cookie" as const, key: "session" }], missing: [{ type: "header" as const, key: "x-skip-proxy" }] }],
    proxy: () => {
      calls += 1;
      return new Response("from proxy", { status: 401 });
    },
  };
  const run = async (headers: Record<string, string>, path = "/admin/settings") => {
    const before = calls;
    const response = await runNextPipeline(new Request(`https://example.com${path}`, { headers }), pipeline, () => new Response("page"));
    return [response.status, calls - before];
  };
  assert.deepEqual(await run({ cookie: "session=1" }), [401, 1], "has matches, missing doesn't: proxy runs");
  assert.deepEqual(await run({}), [200, 0], "no session cookie: no proxy");
  assert.deepEqual(await run({ cookie: "session=1", "x-skip-proxy": "1" }), [200, 0], "missing present: no proxy");
  assert.deepEqual(await run({ cookie: "session=" }), [200, 0], "an empty cookie is no cookie, as in Next.js");
  assert.deepEqual(await run({ cookie: "session=1" }, "/public"), [200, 0], "source doesn't match: no proxy");
});

test("a public request continuation marks only the original Request object", async () => {
  const request = new Request("https://example.com/document.txt");
  await continuePublicRequest(request, current => {
    assert.equal(isPublicContinuation(new Request(current)), false);
    assert.equal(isPublicContinuation(current), true);
    assert.equal(isPublicContinuation(current), false);
    return new Response();
  });
});
// next.config's headers() on a static file are matched as a page's: on the request without the pipeline's internal
// headers (a client can't send one), on the path a page is matched on; the static server's file metadata stays its
// own; every Set-Cookie goes. And only a response that is the file's gets them.
test("static files get next.config headers() as pages do: a stripped request, the page's path, the file's metadata kept, every cookie", async () => {
  const { staticFileHeaders, withStaticHeaders } = await import("../stand-ins/next/request.ts");
  const { applyStaticHeaders, staticFileHeadersFrom } = await import("../stand-ins/next/request.ts");
  const { installStaticHeaders, wrapStaticHandler } = await import("../stand-ins/static-handler.ts");
  const config = {
    headers: async () => [
      { source: "/logo.svg", headers: [{ key: "x-sec", value: "on" }, { key: "ETag", value: '"rule"' }, { key: "Last-Modified", value: "Thu, 01 Jan 1970 00:00:00 GMT" }, { key: "Content-Length", value: "1" }, { key: "Vary", value: "x-rule" }, { key: "Content-Encoding", value: "br" }, { key: "Content-Range", value: "bytes 0-0/1" }, { key: "Cache-Control", value: "public, max-age=9" }, { key: "Set-Cookie", value: "a=1" }] },
      { source: "/:path*", headers: [{ key: "Set-Cookie", value: "b=2" }] },
      { source: "/logo.svg", has: [{ type: "header" as const, key: "x-next-path-prefix" }], headers: [{ key: "x-forged", value: "prefix" }] },
      { source: "/logo.svg", has: [{ type: "header" as const, key: "x-middleware-rewrite" }], headers: [{ key: "x-forged-middleware", value: "yes" }] },
    ],
  };
  // A client-sent internal header doesn't decide a rule.
  const forged = await staticFileHeaders(new Request("https://example.com/logo.svg", { headers: { "x-next-path-prefix": "/admin", "x-middleware-rewrite": "/admin" } }), config);
  assert.deepEqual([forged.get("x-forged"), forged.get("x-forged-middleware"), forged.get("x-sec")], [null, null, "on"]);
  // The path a page is matched on: a spelling the static server reads as the file is matched on its one spelling.
  assert.equal((await staticFileHeaders(new Request("https://example.com/%6Cogo.svg"), config)).get("x-sec"), "on");
  // Every Set-Cookie a rule gives, as on Next.js.
  assert.deepEqual(forged.getSetCookie(), ["a=1", "b=2"]);
  // The static server's validators, range, length and encoding stay, Vary is merged; a rule's Cache-Control wins.
  const file = new Response("abc", { status: 206, headers: { etag: '"f"', "last-modified": "Wed, 16 Dec 2026 00:00:00 GMT", "content-length": "3", vary: "accept-encoding", "content-encoding": "gzip", "content-range": "bytes 0-2/9", "cache-control": "public, max-age=0" } });
  const out = withStaticHeaders(file, forged);
  assert.deepEqual(
    ["etag", "last-modified", "content-length", "vary", "content-encoding", "content-range", "cache-control", "x-sec"].map((key) => out.headers.get(key)),
    ['"f"', "Wed, 16 Dec 2026 00:00:00 GMT", "3", "accept-encoding, x-rule", "gzip", "bytes 0-2/9", "public, max-age=9", "on"],
  );
  assert.deepEqual(out.headers.getSetCookie(), ["a=1", "b=2"]);
  assert.equal(out.status, 206);
  // What describes the bytes is never a rule's, even where the static server set none (identity, a whole file).
  const plain = withStaticHeaders(new Response("abc", { headers: { etag: '"f"' } }), forged);
  assert.deepEqual(["content-encoding", "content-range", "etag", "vary"].map((key) => plain.headers.get(key)), [null, null, '"f"', "x-rule"]);
  // A file a rule matched, with no Cache-Control from either, gets Next.js's public, max-age=0.
  assert.equal(withStaticHeaders(new Response("x", { headers: { etag: '"f"' } }), new Headers({ "x-sec": "on" })).headers.get("cache-control"), "public, max-age=0");
  // Vary is merged, not replaced: the server's dimensions and the rule's, once each; * wins.
  const varied = withStaticHeaders(new Response("x", { headers: { vary: "Accept-Encoding" } }), new Headers({ vary: "x-rule, accept-encoding" }));
  assert.equal(varied.headers.get("vary"), "Accept-Encoding, x-rule");
  assert.equal(withStaticHeaders(new Response("x", { headers: { vary: "*" } }), new Headers({ vary: "x-rule" })).headers.get("vary"), "*");
  // No rule matched: the response is the one given, untouched (no public, max-age=0 either).
  const untouched = new Response(null, { status: 304 });
  assert.equal(withStaticHeaders(untouched, new Headers()), untouched);
  // A real file the router has no path for (an escaped space leading or ending its name) still gets its rules, matched
  // on the path as the router decodes it (Next.js matches it so); a has rule on it too.
  const rules = await config.headers();
  for (const path of ["/%20lead.txt", "/trail.txt%20", "/dir%20/x.txt"])
    assert.equal(staticFileHeadersFrom(rules, new Request(`https://example.com${path}`), config).get("set-cookie"), "b=2", path);
  // Matched on the path as sent (the raw %20), as Next.js does: an exact rule and a capture too.
  const spacedRules = [
    { source: "/%20lead.txt", headers: [{ key: "x-exact", value: "lead" }] },
    { source: "/:file", headers: [{ key: "x-file", value: ":file" }] },
  ];
  const lead = staticFileHeadersFrom(spacedRules, new Request("https://example.com/%20lead.txt"), {});
  assert.equal(lead.get("x-exact"), "lead");
  assert.ok(lead.get("x-file"), "the capture matched");
  // A matched rule's header that can't be sent is never dropped: producing the headers fails (HeaderRuleError, naming
  // the rule and key), and the request with it. A written value like this one fails the build first (headerRuleProblems).
  const { HeaderRuleError, reportHeaderRule } = await import("../stand-ins/next/request.ts");
  const badRules = [{ source: "/logo.svg", headers: [{ key: "x-bad", value: "a\nb" }, { key: "x-good", value: "kept" }] }];
  assert.throws(() => staticFileHeadersFrom(badRules, new Request("https://example.com/logo.svg"), {}), (error: Error) => error instanceof HeaderRuleError && /"x-bad"/.test(error.message) && !/a\nb/.test(error.message));
  const { headerRuleProblems } = await import("../stand-ins/next-config-at-build.ts");
  assert.deepEqual(headerRuleProblems([...badRules, { source: "/x", headers: [{ key: "bad name", value: "1" }, { key: "x-:p", value: "1" }, { key: "x-:0", value: "1" }, { key: "x-ok", value: "café" }] }]), [
    'next.config\'s headers(): the rule for "/logo.svg" has a header "x-bad" whose value no response can carry',
    'next.config\'s headers(): the rule for "/x" has a header whose name no response can carry',
  ]);
  // A value a has param fills: Latin-1 is sent; beyond it, the request fails.
  const whoRules = [{ source: "/:path*", has: [{ type: "cookie" as const, key: "who" }], headers: [{ key: "x-who", value: ":who" }] }];
  assert.equal(staticFileHeadersFrom(whoRules, new Request("https://example.com/logo.svg", { headers: { cookie: "who=caf%C3%A9" } }), {}).get("x-who"), "café");
  assert.throws(() => staticFileHeadersFrom(whoRules, new Request("https://example.com/logo.svg", { headers: { cookie: "who=%E6%9D%B1" } }), {}), HeaderRuleError);
  // A page's run: a 500, as on Next.js.
  const failedPage = await runNextPipeline(new Request("https://example.com/a", { headers: { cookie: "who=%E6%9D%B1" } }), { config: { headers: async () => whoRules } }, () => new Response("page"));
  assert.deepEqual([failedPage.status, failedPage.headers.get("cache-control"), await failedPage.text()], [500, "no-store", ""]);
  // A numeric param in a key (x-:0, filled from an unnamed group) is a dynamic key: not sent, never a build failure.
  const numeric = staticFileHeadersFrom([{ source: "/n/(.*)", headers: [{ key: "x-:0", value: "1" }, { key: "x-n", value: "1" }] }], new Request("https://example.com/n/abc"), {});
  assert.deepEqual([...numeric.keys()], ["x-n"]);
  // The rule-error 500 takes nothing from a merge: not a rule's or a rewrite source's Cache-Control.
  const { ruleErrorResponse, withStaticHeaders: withStatic } = await import("../stand-ins/next/request.ts");
  const kept = ruleErrorResponse();
  assert.equal(withStatic(kept, new Headers({ "cache-control": "public, max-age=600", "x-sec": "on" }), true), kept);
  const cachedSource = await runNextPipeline(new Request("https://example.com/a", { headers: { cookie: "who=%E6%9D%B1" } }), { config: { headers: async () => [{ source: "/a", headers: [{ key: "Cache-Control", value: "public, max-age=600" }] }, ...whoRules] } }, () => new Response("page"));
  assert.deepEqual([cachedSource.status, cachedSource.headers.get("cache-control")], [500, "no-store"]);
  // A rewrite's destination keeps its own headers over the source's rules, and its file metadata either way.
  const target = new Headers({ "x-sec": "destination", etag: '"f"' });
  applyStaticHeaders(target, new Headers({ "x-sec": "source", etag: '"rule"', "content-length": "1", "x-new": "1" }), true);
  assert.deepEqual([target.get("x-sec"), target.get("etag"), target.get("content-length"), target.get("x-new")], ["destination", '"f"', null, "1"]);
  const landed = new Headers([["set-cookie", "a=1"]]);
  applyStaticHeaders(landed, new Headers([["set-cookie", "a=1"], ["set-cookie", "c=3"]]), true);
  assert.deepEqual(landed.getSetCookie(), ["a=1", "c=3"], "the same cookie once");
  // Nitro's static handler, wrapped in place: called unchanged (this, arguments), and only its successful,
  // non-fallthrough result gets the rules; a fallthrough, a throw and a rejection get nothing.
  const event = (path: string) => ({ req: new Request(`https://example.com${path}`), res: { headers: new Headers() } });
  const seen: unknown[] = [];
  const handler = function (this: unknown, e: { req: Request }, ...rest: unknown[]) {
    seen.push(this, rest.length);
    const path = new URL(e.req.url).pathname;
    if (path === "/logo.svg") return "svg";
    if (path === "/old.svg") return "";
    if (path === "/later.svg") return Promise.resolve("svg");
    if (path === "/broken.svg") throw new Error("read failed");
    if (path === "/rejected.svg") return Promise.reject(new Error("read failed"));
    return undefined;
  };
  const wrapped = wrapStaticHandler(handler, (request) => staticFileHeadersFrom(rules, request, config), applyStaticHeaders);
  const self = { app: 1 };
  for (const path of ["/logo.svg", "/old.svg"]) {
    const e = event(path);
    assert.equal(wrapped.call(self, e, "next"), path === "/old.svg" ? "" : "svg");
    assert.ok(e.res.headers.getSetCookie().includes("b=2"), path);
  }
  assert.deepEqual(seen.slice(0, 2), [self, 1], "the same this and arguments");
  const later = event("/later.svg");
  assert.equal(await wrapped.call(self, later), "svg");
  assert.equal(later.res.headers.getSetCookie().length, 1);
  const passed = event("/page");
  assert.equal(wrapped.call(self, passed), undefined);
  assert.equal([...passed.res.headers.keys()].length, 0, "a fallthrough: nothing");
  const broken = event("/broken.svg");
  assert.throws(() => wrapped.call(self, broken), /read failed/);
  const rejected = event("/rejected.svg");
  await assert.rejects(Promise.resolve(wrapped.call(self, rejected)), /read failed/);
  assert.deepEqual([[...broken.res.headers.keys()].length, [...rejected.res.headers.keys()].length], [0, 0], "a failure: nothing");
  // Installed only on the handler Nitro registered, found by identity; with no rules still wrapped for Range
  // answers; serveStatic off: none to wrap, said when rules need headers.
  const { ruleErrorResponse: ruleError } = await import("../stand-ins/next/request.ts");
  const request = { applyStaticHeaders, staticFileHeadersFrom, HeaderRuleError, reportHeaderRule, ruleErrorResponse: ruleError };
  const other = () => undefined;
  const app = (list: unknown[]) => ({ h3: { "~middleware": list } });
  const empty = app([other, handler]);
  assert.equal(installStaticHeaders(empty, handler, [handler], [], config, request), "wrapped");
  assert.notEqual(empty.h3["~middleware"][1], handler);
  assert.deepEqual([empty.h3["~middleware"][0], typeof empty.h3["~middleware"][1]], [other, "function"]);
  const off = app([other]);
  // serveStatic off: the server doesn't start with rules, unless the app says its files are served elsewhere.
  assert.throws(() => installStaticHeaders(off, handler, [], rules, config, request), /would be sent without them/);
  assert.equal(installStaticHeaders(off, handler, [], rules, config, request, true), "served elsewhere");
  const on = app([other, handler]);
  assert.equal(installStaticHeaders(on, handler, [handler], rules, config, request), "wrapped");
  assert.deepEqual([on.h3["~middleware"][0], typeof on.h3["~middleware"][1], on.h3["~middleware"][1] === handler], [other, "function", false]);
  // Registered but replaced in the live middleware (an earlier plugin): the same.
  const replaced = app([other]);
  assert.throws(() => installStaticHeaders(replaced, handler, [handler], rules, config, request), /a plugin replaced it/);
  assert.equal(installStaticHeaders(replaced, handler, [handler], rules, config, request, true), "served elsewhere");
  assert.deepEqual(replaced.h3["~middleware"], [other]);
  // The headers can't be produced after the file was read: the request fails (the file isn't sent without them).
  const failures: unknown[] = [];
  const failing = wrapStaticHandler(handler, () => { throw new HeaderRuleError("/logo.svg", "x-who"); }, applyStaticHeaders, (error) => failures.push(error));
  const failed = event("/logo.svg");
  assert.throws(() => failing.call(self, failed), HeaderRuleError);
  await assert.rejects(Promise.resolve(failing.call(self, event("/later.svg"))), HeaderRuleError);
  assert.deepEqual([failures.length, [...failed.res.headers.keys()].length], [2, 0]);
  // As installed: the answer is the no-store 500, with nothing the handler set (its type, validators) left on it.
  const answering = wrapStaticHandler(handler, () => { throw new HeaderRuleError("/logo.svg", "x-who"); }, applyStaticHeaders, () => {}, ruleError);
  const prepared = event("/logo.svg");
  prepared.res.headers.set("etag", '"f"');
  prepared.res.headers.set("content-type", "image/svg+xml");
  const answer = answering.call(self, prepared) as Response;
  assert.deepEqual([answer.status, answer.headers.get("cache-control"), [...prepared.res.headers.keys()]], [500, "no-store", []]);
});

// Next.js 16.2's static file Range handling (send/range-parser): one range, open-ended, suffix, unsatisfiable
// (416, Content-Range bytes */size), several ranges (combined when they touch, else the whole file), HEAD, If-Range
// (ETag with quotes, or Last-Modified date). Applied to Nitro's static handler answers and srvx's serve() answers.
test("static files answer Range and If-Range as Next.js does, on Nitro's handler and on a Response", async () => {
  const { applyStaticHeaders } = await import("../stand-ins/next/request.ts");
  const { isByteRangeRequest, nextRangePlan, withNextRange, wrapStaticHandler } = await import("../stand-ins/static-handler.ts");
  const text = "0123456789";
  const modified = "Wed, 16 Dec 2026 00:00:00 GMT";
  const file = (status = 200, extra: Record<string, string> = {}) =>
    new Response(status === 304 ? null : text, { status, headers: { "content-length": String(text.length), etag: '"f"', "last-modified": modified, ...extra } });
  const ask = async (headers: Record<string, string>, method = "GET", response = file()) => {
    const out = withNextRange(new Request("https://example.com/f.txt", { method, headers }), response);
    return { status: out.status, headers: out.headers, body: await out.text(), bodyNull: out.body === null };
  };
  // No Range: the file, with Accept-Ranges (as Next.js sends on every static answer); a non-bytes Range is ignored too.
  for (const headers of [{}, { range: "items=0-3" }]) {
    const whole = await ask(headers);
    assert.deepEqual([whole.status, whole.headers.get("accept-ranges"), whole.headers.get("content-range"), whole.body], [200, "bytes", null, text], JSON.stringify(headers));
  }
  assert.equal(isByteRangeRequest(new Request("https://example.com/f", { headers: { range: "bytes=0-1" } })), true);
  assert.equal(isByteRangeRequest(new Request("https://example.com/f", { headers: { range: "items=0-1" } })), false);
  // One valid range, leading spaces allowed; open-ended; suffix; a suffix longer than the file is unsatisfiable.
  const single = await ask({ range: " bytes=0-3" });
  assert.deepEqual([single.status, single.headers.get("content-range"), single.headers.get("content-length"), single.body],
    [206, `bytes 0-3/${text.length}`, "4", "0123"]);
  const open = await ask({ range: "bytes=6-" });
  assert.deepEqual([open.status, open.headers.get("content-range"), open.body], [206, `bytes 6-9/${text.length}`, "6789"]);
  const suffix = await ask({ range: "bytes=-3" });
  assert.deepEqual([suffix.status, suffix.headers.get("content-range"), suffix.body], [206, `bytes 7-9/${text.length}`, "789"]);
  assert.equal((await ask({ range: "bytes=-10" })).status, 206);
  const longSuffix = await ask({ range: "bytes=-11" });
  assert.deepEqual([longSuffix.status, longSuffix.headers.get("content-range")], [500, `bytes */${text.length}`]);
  // Unsatisfiable in a production build: Next's App Router-only error fallback answers 500 "Internal Server Error"
  // (the status and headers Next 16.2 sends; Content-Range stays bytes */size, the body's ETag/length/type replace the
  // file's, Last-Modified stays the file's); dev Next renders its error page at 416.
  for (const range of ["bytes=10-", "bytes=10-20", "bytes=5-2", "bytes=abc"]) {
    const bad = await ask({ range });
    assert.deepEqual([bad.status, bad.headers.get("content-range"), bad.headers.get("accept-ranges")], [500, `bytes */${text.length}`, "bytes"], range);
  }
  const builtError = await ask({ range: "bytes=10-" });
  assert.deepEqual(
    ["content-type", "content-length", "etag", "cache-control", "last-modified", "vary", "content-range", "accept-ranges"].map((key) => builtError.headers.get(key)),
    ["text/plain; charset=UTF-8", "21", '"66fci67lppl"', "private, no-cache, no-store, max-age=0, must-revalidate", modified, "Accept-Encoding", `bytes */${text.length}`, "bytes"],
  );
  assert.equal(builtError.body, "Internal Server Error");
  assert.equal(withNextRange(new Request("https://example.com/f.txt", { headers: { range: "bytes=10-" } }), file(), "dev").status, 416);
  // Several ranges: disjoint stay separate, so send streams the whole file (200); overlapping/adjacent combine to one 206.
  const several = await ask({ range: "bytes=0-1,4-5" });
  assert.deepEqual([several.status, several.headers.get("content-range"), several.body], [200, null, text]);
  const combined = await ask({ range: "bytes=4-5,2-4" });
  assert.deepEqual([combined.status, combined.headers.get("content-range"), combined.body], [206, `bytes 2-5/${text.length}`, "2345"]);
  const adjacent = await ask({ range: "bytes=0-1,2-3" });
  assert.deepEqual([adjacent.status, adjacent.headers.get("content-range"), adjacent.body], [206, `bytes 0-3/${text.length}`, "0123"]);
  // HEAD with a Range: the status and headers, no body.
  const head = await ask({ range: "bytes=0-3" }, "HEAD");
  assert.deepEqual([head.status, head.headers.get("content-range"), head.headers.get("content-length"), head.body, head.bodyNull],
    [206, `bytes 0-3/${text.length}`, "4", "", true]);
  // If-Range: an ETag (any value containing the response's ETag) or Last-Modified not before the response's matches;
  // a stale or unparseable validator streams the whole file with 200, not 206 or 416.
  for (const [ifRange, status] of [[`"f"`, 206], [`W/"f"`, 206], [`"x"`, 200]] as const) {
    const out = await ask({ range: "bytes=0-3", "if-range": ifRange });
    assert.deepEqual([out.status, out.headers.get("content-range"), out.body], [status, status === 206 ? `bytes 0-3/${text.length}` : null, status === 206 ? "0123" : text], ifRange);
  }
  for (const [ifRange, status] of [[modified, 206], ["Thu, 17 Dec 2026 00:00:00 GMT", 206], ["Tue, 15 Dec 2026 00:00:00 GMT", 200], ["not a date", 200]] as const) {
    const out = await ask({ range: "bytes=0-3", "if-range": ifRange });
    assert.equal(out.status, status, ifRange);
  }
  // A stale If-Range wins over an unsatisfiable Range: send sets the parsed range to -2 before checking -1.
  assert.equal((await ask({ range: "bytes=100-200", "if-range": '"x"' })).status, 200);
  // 304 keeps Accept-Ranges (send has set it before notModified removes content headers).
  const notModified = await ask({}, "GET", file(304));
  assert.deepEqual([notModified.status, notModified.headers.get("accept-ranges"), notModified.body], [304, "bytes", ""]);
  assert.equal(nextRangePlan(new Request("https://example.com/f", { headers: { range: "bytes=0-3" } }), 10, new Headers({ etag: '"f"' })).kind, "partial");

  // The same answers through wrapStaticHandler: Nitro's own headers/status are updated for 206, the body sliced; a
  // bytes Range asks Nitro's handler for the identity variant; no Range leaves the request untouched.
  const seen: string[] = [];
  const original = async (event: { req: Request; res: { headers: Headers } }) => {
    seen.push(event.req.headers.get("accept-encoding") ?? "-");
    event.res.headers.set("etag", '"f"');
    event.res.headers.set("last-modified", modified);
    event.res.headers.set("content-type", "text/plain; charset=utf-8");
    event.res.headers.set("content-length", String(text.length));
    return Buffer.from(text);
  };
  const wrapped = wrapStaticHandler(original, () => new Headers({ "x-sec": "on" }), applyStaticHeaders);
  for (const [range, method] of [["bytes=0-3", "GET"], ["bytes=-3", "HEAD"], ["bytes=100-200", "GET"], ["bytes=0-1,4-5", "GET"]] as const) {
    const event = {
      req: new Request("https://example.com/f.txt", { method, headers: { range, "accept-encoding": "gzip" } }),
      res: { headers: new Headers() },
    };
    const result = await wrapped.call({}, event);
    if (result instanceof Response) {
      assert.deepEqual([result.status, result.headers.get("content-range"), result.headers.get("x-sec"), result.headers.get("accept-ranges")], [500, `bytes */${text.length}`, "on", "bytes"], `${method} ${range}`);
      assert.equal(await result.text(), method === "HEAD" ? "" : "Internal Server Error");
    } else {
      const body = Buffer.from(result as Uint8Array).toString();
      const expected = range === "bytes=0-3" ? [206, "0123"] : range === "bytes=-3" ? [206, "789"] : [200, text];
      assert.deepEqual([event.res.status ?? 200, body, event.res.headers.get("x-sec"), event.res.headers.get("accept-ranges")], [...expected, "on", "bytes"], `${method} ${range}`);
    }
  }
  assert.deepEqual(seen, ["-", "-", "-", "-"], "a Range request reads the identity asset");
  const plain = await wrapped.call({}, { req: new Request("https://example.com/f.txt", { headers: { "accept-encoding": "gzip" } }), res: { headers: new Headers() } });
  assert.equal(Buffer.from(plain as Uint8Array).toString(), text);
  assert.deepEqual(seen.at(-1), "gzip");
});

// proxy.ts and next.config headers() on one response, pinned: the headers a continuation (NextResponse.next())
// sets win a collision with a rule's; a response proxy.ts answers itself gets the rule's on top.
// vite dev: the head Vite's public-file middleware writes itself gets the rules; a request it passes on (a module,
// an import or ?url request, anything not a public file) doesn't, even if it carries a file's status or ETag. With
// no rule matched nothing is wrapped. Cookies the responder set stay, the rules' are added; Vary is merged.
test("vite dev's public files get the rules on the head the public middleware writes, and only that", async () => {
  const { withPublicHeaders } = await import("../stand-ins/static-headers-dev.ts");
  const { createServer } = await import("node:http");
  const rules = new Headers([["x-sec", "on"], ["etag", '"rule"'], ["vary", "x-rule"], ["set-cookie", "a=1"], ["set-cookie", "b=2"]]);
  type Next = (error?: unknown) => void;
  const publicFiles = (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, next: Next) => {
    if (req.url === "/logo.svg") {
      res.setHeader("set-cookie", "own=1");
      res.writeHead(200, { ETag: '"f"', Vary: "Accept-Encoding", "Content-Length": "3" });
      return res.end("svg");
    }
    if (req.url === "/old.svg") {
      res.writeHead(304);
      return res.end();
    }
    if (req.url === "/range.png") {
      res.setHeader("Content-Range", "bytes */9");
      res.statusCode = 416;
      return res.end();
    }
    next();
  };
  const errors: unknown[] = [];
  const wrapped = withPublicHeaders(publicFiles, (req) => {
    if (req.headers["x-throw"]) throw new Error("rules failed");
    return req.headers["x-no-rules"] ? new Headers() : rules;
  }, (error) => errors.push(error));
  const server = createServer((req, res) => wrapped(req, res, () => {
    // What answers after the public middleware (a module, the app): looks like a file, isn't one.
    res.writeHead(200, { etag: '"f"' });
    res.end("module");
  }));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as import("node:net").AddressInfo;
  try {
    const get = (path: string) => fetch(`http://127.0.0.1:${port}${path}`);
    const file = await get("/logo.svg");
    assert.deepEqual([file.headers.get("x-sec"), file.headers.get("etag"), file.headers.get("vary"), file.headers.get("cache-control"), await file.text()], ["on", '"f"', "Accept-Encoding, x-rule", "public, max-age=0", "svg"]);
    assert.deepEqual(file.headers.getSetCookie(), ["own=1", "a=1", "b=2"]);
    const notModified = await get("/old.svg");
    assert.deepEqual([notModified.status, notModified.headers.get("x-sec")], [304, "on"]);
    const unsatisfiable = await get("/range.png");
    assert.deepEqual([unsatisfiable.status, unsatisfiable.headers.get("x-sec"), unsatisfiable.headers.get("content-range")], [416, "on", "bytes */9"]);
    for (const path of ["/src/main.tsx", "/logo.svg?import", "/logo.svg?url"]) {
      const other = await get(path);
      assert.deepEqual([other.headers.get("x-sec"), other.headers.getSetCookie(), await other.text()], [null, [], "module"], path);
    }
    const none = await fetch(`http://127.0.0.1:${port}/logo.svg`, { headers: { "x-no-rules": "1" } });
    assert.deepEqual([none.headers.get("cache-control"), none.headers.get("vary"), none.headers.getSetCookie()], [null, "Accept-Encoding", ["own=1"]], "no rule matched: as Vite sent it");
    // Producing the rules fails: a module request still passes through (they aren't even worked out for it), and a
    // file isn't sent without them (a 500 with no body).
    const module = await fetch(`http://127.0.0.1:${port}/src/main.tsx`, { headers: { "x-throw": "1" } });
    assert.deepEqual([module.status, await module.text()], [200, "module"]);
    assert.equal(errors.length, 0, "never worked out for a pass-through");
    const thrown = await fetch(`http://127.0.0.1:${port}/logo.svg`, { headers: { "x-throw": "1" } });
    assert.deepEqual([thrown.status, await thrown.text(), thrown.headers.get("x-sec"), thrown.headers.get("cache-control")], [500, "", null, "no-store"], "the file isn't sent without its headers, and no cache keeps that");
    assert.equal(errors.length, 1);
  } finally {
    server.close();
  }
});

// Hidden files under public/ (including .well-known: send's dotfiles: "ignore" checks every segment) are
// refused as on Next.js, while a missing hidden path or a normal file is untouched.
test("hidden public files are identified and refused, in Vite dev's public middleware too", async () => {
  const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const root = mkdtempSync(join(tmpdir(), "hidden-public-"));
  try {
    mkdirSync(join(root, "public/sub"), { recursive: true });
    mkdirSync(join(root, "public/.well-known"), { recursive: true });
    mkdirSync(join(root, "public/.private"), { recursive: true });
    writeFileSync(join(root, "public/.secret"), "SECRET");
    writeFileSync(join(root, "public/sub/.hidden.txt"), "HIDDEN");
    writeFileSync(join(root, "public/.well-known/security.txt"), "WELLKNOWN");
    writeFileSync(join(root, "public/.well-known/.secret"), "NESTED-SECRET");
    writeFileSync(join(root, "public/.private/visible.txt"), "VISIBLE");
    writeFileSync(join(root, "public/plain.txt"), "PLAIN");
    const dir = join(root, "public");
    for (const [path, hidden] of [
      ["/.secret", true], ["/sub/.hidden.txt", true], ["/.well-known/security.txt", false],
      ["/.well-known/.secret", true], ["/.private/visible.txt", false],
      ["/%2esecret", true], ["/plain.txt", false], ["/sub/plain.txt", false], ["/", false],
    ] as const) assert.equal(hiddenPublicPath(path), hidden, path);
    for (const [base, path, hidden] of [
      ["", "/.secret", true], ["", "/sub/.hidden.txt", true], ["", "/.well-known/security.txt", false],
      ["", "/.well-known/.secret", true], ["", "/.private/visible.txt", false],
      ["", "/.missing", false], ["", "/plain.txt", false],
      ["/base", "/base/.secret", true], ["/base", "/.secret", false],
    ] as const) assert.equal(hiddenPublicFile(dir, base, path), hidden, `${base} ${path}`);
    const refusal = hiddenPublicFileResponse();
    assert.deepEqual([refusal.status, refusal.body, refusal.headers.get("cache-control")], [500, null, "no-store"]);

    const { staticHeadersDev } = await import("../stand-ins/static-headers-dev.ts");
    const seen: string[] = [];
    function viteServePublicMiddleware(req: { url?: string }, res: { statusCode: number; setHeader: (name: string, value: string) => void; end: (body?: string) => void }) {
      seen.push(req.url ?? "");
      res.statusCode = 200;
      res.end("FILE");
    }
    const plugin = staticHeadersDev("");
    (plugin.config as (config: { root: string; publicDir: string }) => unknown)({ root, publicDir: "public" });
    const define = (plugin.configEnvironment as (name: string, config: { define: Record<string, string> }) => { define: Record<string, string> } | undefined)("nitro", { define: { EXISTING: "1" } });
    assert.deepEqual(define?.define["process.env.NEXT_TO_START_DEV_PUBLIC_DIR"], JSON.stringify(dir));
    type Handler = (req: unknown, res: unknown, next: () => void) => void;
    const early: Handler[] = [];
    const server = {
      config: { root, publicDir: dir, plugins: [], logger: { warn() {}, error() {} } },
      middlewares: {
        stack: [{ handle: viteServePublicMiddleware as unknown as Handler }],
        use(handler: Handler) { early.push(handler); },
      },
    };
    const install = await (plugin.configureServer as unknown as (server: unknown) => Promise<() => void>)(server);
    install();
    assert.equal(early.length, 1, "an early middleware is registered before Vite's public-file one");
    const call = async (handler: Handler, path: string, originalUrl = path) => {
      const headers: Record<string, string> = {};
      let body = "";
      let passed = false;
      let ended = false;
      let finish!: () => void;
      const finished = new Promise<void>((done) => { finish = done; });
      const req = { url: path, originalUrl, method: "GET", headers: {} };
      const res = {
        statusCode: 0,
        setHeader(name: string, value: string) { headers[name.toLowerCase()] = value; },
        end(chunk?: string) { if (ended) return; ended = true; body = chunk ?? ""; finish(); },
      };
      handler(req, res, () => { passed = true; finish(); });
      await finished;
      return { status: res.statusCode, body, headers, passed };
    };
    const get = (path: string, originalUrl = path) => call(server.middlewares.stack[0]!.handle as unknown as Handler, path, originalUrl);
    const getEarly = (path: string) => call(early[0]!, path);
    for (const [path, expected] of [
      ["/.secret", "refused"], ["/sub/.hidden.txt", "refused"], ["/.well-known/.secret", "refused"],
      ["/.well-known/security.txt", "file"], ["/.private/visible.txt", "file"], ["/plain.txt", "file"], ["/missing/.secret", "file"],
    ] as const) {
      seen.length = 0;
      const result = await get(path);
      if (expected === "refused") assert.deepEqual([result.status, result.body, result.headers["cache-control"], seen], [400, "", "no-store", []], path);
      else assert.deepEqual([result.status, result.body, seen], [200, "FILE", [path]], path);
    }
    for (const [path, refused] of [
      ["/.secret", true], ["/sub/.hidden.txt", true], ["/public/.secret", true],
      [`/@fs${dir}/.secret`, true], [`/@fs${dir}/sub/.hidden.txt`, true],
      ["/.well-known/security.txt", false], [`/public/.well-known/security.txt`, false], [`/@fs${dir}/.well-known/security.txt`, false],
    ] as const) {
      const result = await getEarly(path);
      if (refused) assert.deepEqual([result.status, result.body, result.passed], [400, "", false], path);
      else assert.deepEqual([result.status, result.body, result.passed], [0, "", true], path);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("proxy.ts and header rules on one response: a continuation's headers win, a terminal response gets the rules", async () => {
  const config = { headers: async () => [{ source: "/:path*", headers: [{ key: "x-col", value: "rule" }, { key: "x-rule-only", value: "rule" }] }] };
  const continued = await runNextPipeline(new Request("https://example.com/a"), {
    config,
    proxy: () => {
      const response = NextResponse.next();
      response.headers.set("x-col", "proxy");
      return response;
    },
  }, () => new Response("page"));
  assert.deepEqual([continued.headers.get("x-col"), continued.headers.get("x-rule-only")], ["proxy", "rule"]);
  // proxy.ts's Set-Cookie replaces every rule cookie, whatever its name (Next.js 16.2, measured); without one, they stay.
  const cookieRules = { headers: async () => [{ source: "/:path*", headers: [{ key: "Set-Cookie", value: "a=1" }, { key: "Set-Cookie", value: "b=2" }] }] };
  const withCookie = await runNextPipeline(new Request("https://example.com/a"), {
    config: cookieRules,
    proxy: () => {
      const response = NextResponse.next();
      response.cookies.set("a", "proxy");
      return response;
    },
  }, () => new Response("page"));
  assert.deepEqual(withCookie.headers.getSetCookie(), ["a=proxy; Path=/"]);
  const withoutCookie = await runNextPipeline(new Request("https://example.com/a"), { config: cookieRules, proxy: () => NextResponse.next() }, () => new Response("page"));
  assert.deepEqual(withoutCookie.headers.getSetCookie(), ["a=1", "b=2"]);
  const terminalCookie = await runNextPipeline(new Request("https://example.com/a"), {
    config: cookieRules,
    proxy: () => new Response("stop", { headers: { "set-cookie": "a=term; Path=/" } }),
  }, () => new Response("page"));
  assert.deepEqual(terminalCookie.headers.getSetCookie(), ["a=term; Path=/"]);
  // Only the rules' cookies go: the pipeline's own router marker (a prefix rewrite) and its clearing of a stale one
  // stay beside proxy.ts's cookie.
  const page = { accept: "text/html" };
  const prefixed = await runNextPipeline(new Request("https://example.com/a", { headers: page }), {
    config: cookieRules,
    proxy: () => {
      const response = NextResponse.rewrite(new URL("https://example.com/en/a"));
      response.cookies.set("a", "proxy");
      return response;
    },
  }, () => new Response("page"));
  assert.deepEqual(prefixed.headers.getSetCookie(), ["__next_path_prefix=%2Fen; Path=/; SameSite=Lax", "a=proxy; Path=/"]);
  const cleared = await runNextPipeline(new Request("https://example.com/a", { headers: { ...page, cookie: "__next_path_prefix=%2Fen" } }), {
    config: cookieRules,
    proxy: () => {
      const response = NextResponse.next();
      response.cookies.set("a", "proxy");
      return response;
    },
  }, () => new Response("page"));
  assert.deepEqual(cleared.headers.getSetCookie(), ["__next_path_prefix=; Path=/; Max-Age=0; SameSite=Lax", "a=proxy; Path=/"]);
  const terminal = await runNextPipeline(new Request("https://example.com/a"), { config, proxy: () => new Response("stop", { headers: { "x-col": "proxy" } }) }, () => new Response("page"));
  assert.deepEqual([terminal.headers.get("x-col"), terminal.headers.get("x-rule-only")], ["rule", "rule"]);
});

test("route cookies follow proxy refreshes, including repeated values, chunks and deletes", async () => {
  const refresh = ["theme.0=dark; Path=/", "theme.1=compact; Path=/"];
  const clear = refresh.map(line => `${line.split("=")[0]}=; Path=/; Max-Age=0`);
  const check = async (before: string[], after: string[], rewrite = false) => {
    const response = await runNextPipeline(new Request("https://example.com/preferences"), {
      config: {},
      proxy(request) {
        if (request.nextUrl.pathname === "/save") return NextResponse.next();
        const result = rewrite ? NextResponse.rewrite(new URL("/save", request.url)) : NextResponse.next();
        for (const cookie of before) result.headers.append("set-cookie", cookie);
        return result;
      },
    }, () => {
      const headers = new Headers({ location: "/saved" });
      for (const cookie of after) headers.append("set-cookie", cookie);
      return new Response(null, { status: 302, headers });
    });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/saved");
    assert.deepEqual(response.headers.getSetCookie(), [...before, ...after]);
  };
  await check(refresh, clear);
  await check(clear, refresh);
  await check(refresh, []);
  await check(refresh, ["theme.0=light; Path=/", "theme.1=large; Path=/settings", "color=red; Path=/"]);
  await check(refresh, [...clear, ...refresh]);
  await check(refresh, clear, true);
  const rewritten = await runNextPipeline(new Request("https://example.com/preferences"), {
    config: {},
    proxy(request) {
      const source = request.nextUrl.pathname === "/preferences";
      const result = source ? NextResponse.rewrite(new URL("/save", request.url)) : NextResponse.next();
      result.headers.append("set-cookie", source ? "theme=dark; Path=/" : "theme=light; Path=/");
      return result;
    },
  }, () => new Response(null, { headers: { "set-cookie": "theme=dark; Path=/" } }));
  assert.deepEqual(rewritten.headers.getSetCookie(), ["theme=dark; Path=/"]);

  // Merely passing through a proxy does not change config-rule precedence.
  const rules = { headers: async () => [{ source: "/:path*", headers: [{ key: "Set-Cookie", value: "theme=rule; Path=/" }] }] };
  for (const pipeline of [{ config: rules }, { config: rules, proxy: () => NextResponse.next() }]) {
    const response = await runNextPipeline(new Request("https://example.com/preferences"), pipeline,
      () => new Response(null, { headers: { "set-cookie": "theme=route; Path=/" } }));
    assert.deepEqual(response.headers.getSetCookie(), ["theme=route; Path=/", "theme=rule; Path=/"]);
  }
});

const { clientStylesheetNames } = await import("../stand-ins/client-stylesheets.ts");
const { devServer } = await import("../stand-ins/dev-server.ts");

test("Next peers run through Vite in Nitro's dev worker without changing build resolution", () => {
  const plugin = devServer({ appDir: ".", replacedModules: [], nextPeers: ["a-next-peer"] })[0]!;
  assert.equal(plugin.apply, "serve");
  const config = plugin.configEnvironment as (name: string) => unknown;
  assert.equal(config("ssr"), undefined);
  assert.equal(config("client"), undefined);
  assert.deepEqual(config("nitro"), { resolve: { noExternal: ["a-next-peer"] } });
});

// the fixture (next-intl): the RSC's client reference shared/NextIntlClientProvider.js exports default, which the
// package entry re-exports as NextIntlClientProvider; the browser loaded the raw module beside the pre-bundled
// entry, so useTranslations found no provider under vite dev.
test("vite dev: a package's client reference comes from its entry under the name the entry re-exports it as", async () => {
  const { parseAst } = await import("rolldown/parseAst");
  const root = mkdtempSync(join(tmpdir(), "client-ref-"));
  try {
    const pkg = join(root, "node_modules/intl-like");
    const write = (path: string, text: string) => {
      mkdirSync(join(pkg, path, ".."), { recursive: true });
      writeFileSync(join(pkg, path), text);
    };
    write("package.json", JSON.stringify({ name: "intl-like", type: "module", exports: { ".": { "react-server": "./server.js", development: "./index.js", default: "./prod.js" } } }));
    write("index.js", `export { useT } from "./hooks.js";\nexport { default as IntlProvider, Extra } from "./shared/Provider.js";\nexport * from "./more.js";\n`);
    write("prod.js", "export {};\n");
    write("hooks.js", "export function useT() {}\n");
    write("more.js", `export { Local as Other } from "./shared/Provider.js";\n`);
    write("shared/Provider.js", `"use client";\nfunction Provider() {}\nfunction Extra() {}\nfunction Local() {}\nfunction Own() {}\nexport { Provider as default, Extra, Local, Own };\n`);
    mkdirSync(join(root, "node_modules/.vite/deps"), { recursive: true });
    writeFileSync(join(root, "node_modules/.vite/deps/intl-like.js"), "function useT() {}\nfunction IntlProvider() {}\nfunction Extra() {}\nfunction Other() {}\nexport { useT, IntlProvider, Extra, Other };\n");
    const plugin = devServer({ appDir: root, replacedModules: [] }).find((p) => p.name === "next-to-start:dev-client-references-from-package-entry")!;
    const file = join(pkg, "shared/Provider.js");
    const load = plugin.load as (this: unknown, id: string) => Promise<string | null>;
    const proxy = await load.call({
      environment: { config: { mode: "development" } },
      parse: (code: string) => parseAst(code),
      // Vite resolves the optimized package to its pre-bundled chunk.
      resolve: async (source: string, importer: string) =>
        source === "intl-like" ? { id: join(root, "node_modules/.vite/deps/intl-like.js?v=1"), external: false } : { id: join(importer, "..", source), external: false },
    }, `\0virtual:vite-rsc/client-in-server-package-proxy/${encodeURIComponent(file)}`);
    assert.equal(proxy, `export { IntlProvider as default, Extra, Other as Local } from "intl-like";\nexport { Own } from ${JSON.stringify(file)};`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// the fixture: serverExternalPackages ['twoslash'], which only packages/rehype-shiki reaches (through
// @shikijs/twoslash), so pnpm links it nowhere near the app; vite dev ran it in the module runner and
// @typescript/vfs's ESM build threw "require is not defined" on every page.
test("vite dev keeps a server external the app's dependency graph installs only under a workspace package with Node", async () => {
  const { symlinkSync } = await import("node:fs");
  const root = mkdtempSync(join(tmpdir(), "dev-externals-"));
  try {
    const write = (path: string, json: object) => {
      mkdirSync(join(root, path, ".."), { recursive: true });
      writeFileSync(join(root, path), JSON.stringify(json));
    };
    write("apps/web/package.json", { name: "web", dependencies: { "@fx/md": "workspace:*" } });
    write("packages/md/package.json", { name: "@fx/md", dependencies: { "shiki-like": "1.0.0" } });
    write("packages/md/node_modules/shiki-like/package.json", { name: "shiki-like", dependencies: { "ext-only": "1.0.0" } });
    write("packages/md/node_modules/shiki-like/node_modules/ext-only/package.json", { name: "ext-only" });
    mkdirSync(join(root, "apps/web/node_modules/@fx"), { recursive: true });
    symlinkSync(join(root, "packages/md"), join(root, "apps/web/node_modules/@fx/md"));
    const plugin = devServer({ appDir: join(root, "apps/web"), replacedModules: [], serverExternals: ["ext-only", "not-installed"] })
      .find((p) => p.name === "next-to-start:dev-server-externals")!;
    assert.equal(plugin.apply, "serve");
    const config = plugin.configEnvironment as (name: string) => unknown;
    assert.deepEqual(config("rsc"), { resolve: { external: ["ext-only"] } });
    assert.deepEqual(config("ssr"), { resolve: { external: ["ext-only"] } });
    assert.equal(config("client"), undefined);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// the fixture's next.json.mjs imports ./public/blog-data.json; with its proxy wired, the public-file guard's
// fs.deny made vite dev refuse to load that module ("Failed to load url /public/blog-data.json").
test("vite dev with a proxy: server code can import a module from public/, while the browser's URLs stay guarded", async () => {
  const { staticProxyDev } = await import("../stand-ins/static-proxy-dev.ts");
  const root = mkdtempSync(join(tmpdir(), "public-import-"));
  try {
    mkdirSync(join(root, "public"));
    writeFileSync(join(root, "public/blog-data.json"), '{"posts":[]}');
    writeFileSync(join(root, "public/logo.png"), "png");
    const plugin = staticProxyDev("");
    const config = (plugin.config as (config: object, env: { isPreview: boolean }) => { server: { fs: { deny: string[] } } })({ root, publicDir: "public" }, { isPreview: false });
    assert.ok(config.server.fs.deny.some((pattern) => pattern.endsWith("/public/**")));
    const load = plugin.load as (this: unknown, id: string) => string | null;
    const server = { environment: { config: { consumer: "server" } } };
    assert.equal(load.call(server, join(root, "public/blog-data.json")), '{"posts":[]}');
    assert.equal(load.call({ environment: { config: { consumer: "client" } } }, join(root, "public/blog-data.json")), null);
    assert.equal(load.call(server, join(root, "public/logo.png")), null);
    assert.equal(load.call(server, `${join(root, "public/blog-data.json")}?url`), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a built server without NODE_ENV loads production dotenv files before app imports", async () => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const cwd = mkdtempSync(join(tmpdir(), "start-runtime-env-"));
  try {
    writeFileSync(join(cwd, ".env.production"), "DOTENV_RUNTIME_TEST=production-file\n");
    writeFileSync(join(cwd, ".env.development"), "DOTENV_RUNTIME_TEST=development-file\n");
    writeFileSync(join(cwd, ".env.test"), "DOTENV_RUNTIME_TEST=test-file\n");
    writeFileSync(join(cwd, ".env.local"), "DOTENV_RUNTIME_LOCAL=local\n");
    const env = { ...process.env };
    delete env.NODE_ENV;
    delete env.DOTENV_RUNTIME_TEST;
    delete env.DOTENV_RUNTIME_LOCAL;
    const module = new URL("../stand-ins/runtime-env-bootstrap.mjs", import.meta.url);
    const run = (env: NodeJS.ProcessEnv, development = false) => execFileSync(process.execPath, [
      "--input-type=module", "--eval",
      `(await import(${JSON.stringify(module.href)})).loadRuntimeEnv(${development}); console.log(process.env.NODE_ENV, process.env.DOTENV_RUNTIME_TEST, process.env.DOTENV_RUNTIME_LOCAL ?? "none");`,
    ], { cwd, env, encoding: "utf8" }).trim();
    assert.equal(run(env), "production production-file local");
    assert.equal(run({ ...env, NODE_ENV: "development" }), "development production-file local");
    assert.equal(run(env, true), "development development-file local");
    assert.equal(run({ ...env, NODE_ENV: "test" }), "test test-file none");
    assert.equal(run({ ...env, DOTENV_RUNTIME_TEST: "explicit" }), "production explicit local");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("the build config and server startup expand .env like Next 16.2.0 without changing supplied env", async () => {
  const { execFileSync } = await import("node:child_process");
  // Source line and the answer measured with Next's @next/env 16.2.0.
  const rows = {
    ".env.production.local": [
      ["FILE=first", "first"],
      ["EMPTY=", ""],
      ["LATER_FILE=[$BASE]", "[]"],
      ["LATER_DEFAULT=${BASE:-file-default}", "file-default"],
    ],
    ".env.local": [
      ["EARLIER_FILE=[$FILE]", "[first]"],
    ],
    ".env.production": [
      ["PROD=[${FILE}]", "[first]"],
    ],
    ".env": [
      ["FILE=last", "first"],
      ["PROC=override", "process"],
      ["EMPTY_PROC=override", ""],
      ["PROC_REF=[$PROC]", "[process]"],
      ["BACK=$PROC_REF", "[process]"],
      ["FORWARD=${AFTER}", "after"],
      ["AFTER=after", "after"],
      ["UNDEFINED=[$MISSING]", "[]"],
      ["DEFAULT=${MISSING:-fallback}", "fallback"],
      ["DEFAULT_SET=${PROC:-fallback}", "process"],
      ["DEFAULT_EMPTY=${EMPTY:-fallback}", "fallback"],
      ["DEFAULT_EMPTY_PROC=${EMPTY_PROC:-fallback}", "fallback"],
      ["NO_COLON_DEFAULT=${MISSING-fallback}", "-fallback}"],
      ["ESCAPED=\\$PROC/\\${PROC}", "$PROC/${PROC}"],
      ["SINGLE='$PROC'", "process"],
      ['DOUBLE="$PROC"', "process"],
      ["BACKTICK=`$PROC`", "process"],
      ["DB_USER=demo", "demo"],
      ["DB_PASS=dummy", "dummy"],
      ["DSN=postgres://$DB_USER:$DB_PASS@localhost/app", "postgres://demo:dummy@localhost/app"],
      ["BASE=https://example.test", "https://example.test"],
      ["NEXT_PUBLIC_TEST_URL=$BASE/app", "https://example.test/app"],
      ["PROC_LITERAL=override", "process"], // Next expands even the shell value when a file defines the same key.
      ["PROC_LITERAL_REF=$PROC_LITERAL", "process"],
    ],
  };
  const expected = Object.fromEntries(Object.values(rows).flat().map(([line, value]) => [line.split("=")[0], value]));
  const cwd = mkdtempSync(join(tmpdir(), "start-env-expansion-"));
  try {
    for (const [file, lines] of Object.entries(rows)) writeFileSync(join(cwd, file), lines.map(([line]) => line).join("\n") + "\n");
    // Like the generated config: the loader uses the app directory, not the Vite process cwd.
    const start = join(cwd, "src/start");
    mkdirSync(start, { recursive: true });
    for (const file of ["load-env.ts", "runtime-env-bootstrap.mjs"]) {
      writeFileSync(join(start, file), readFileSync(new URL(`../stand-ins/${file}`, import.meta.url)));
    }
    const snapshot = `console.log(JSON.stringify(Object.fromEntries(${JSON.stringify(Object.keys(expected))}.map(key => [key, process.env[key]]))));`;
    writeFileSync(join(cwd, "config-snapshot.mjs"), snapshot);
    const env = { NODE_ENV: "production", PROC: "process", EMPTY_PROC: "", PROC_LITERAL: "$PROC" };
    function run(dir: string, script: string) {
      return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "--eval", script], { cwd: dir, env, encoding: "utf8" }));
    }
    const next = import.meta.resolve("@next/env");
    assert.deepEqual(run(cwd, `import next from ${JSON.stringify(next)}; next.loadEnvConfig(process.cwd()); ${snapshot}`), expected);
    // Unlike the pinned expander's rewrite of a supplied value containing a ref,
    // keep the supplied value itself verbatim. Dependent file values still expand.
    const startExpected = { ...expected, PROC_LITERAL: "$PROC" };
    assert.deepEqual(run(cwd, `import { loadRuntimeEnv } from "./src/start/runtime-env-bootstrap.mjs"; loadRuntimeEnv(); await import("./config-snapshot.mjs");`), startExpected);
    assert.deepEqual(run(start, `import "./load-env.ts"; import "../../config-snapshot.mjs";`), startExpected);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

// the fixture generates its Auth.js secret only `if (process.env.NEXT_RUNTIME === "nodejs")`; on the built
// server that read undefined, so every auth call failed with MissingSecret.
test("the server-start loader makes NEXT_RUNTIME nodejs, as Next.js's server code sees it, before app modules load", async () => {
  const { execFileSync } = await import("node:child_process");
  const loader = new URL("../stand-ins/runtime-env-bootstrap.mjs", import.meta.url).href;
  // What an app module loaded after the bootstrap reads, in a fresh process (no .env files in the cwd).
  const read = (env: Record<string, string>) =>
    execFileSync(process.execPath, ["--input-type=module", "-e", `(await import(${JSON.stringify(loader)})).loadRuntimeEnv(); console.log(process.env.NEXT_RUNTIME === "nodejs" ? "nodejs" : String(process.env.NEXT_RUNTIME))`], {
      env: { PATH: process.env.PATH ?? "", ...env },
      cwd: new URL("../stand-ins/", import.meta.url),
    }).toString().trim();
  assert.equal(read({}), "nodejs");
  assert.equal(read({ NEXT_RUNTIME: "edge" }), "edge", "a value set outside is kept");
});

test("an icons list in metadata becomes link tags with their own rel", () => {
  const { links } = metadataToHead({ icons: [{ rel: "apple-touch-icon", url: "/apple.png" }, { rel: "icon", type: "image/png", sizes: "32x32", url: "/32.png" }] });
  assert.deepEqual(links, [
    { rel: "apple-touch-icon", href: "/apple.png" },
    { rel: "icon", href: "/32.png", type: "image/png", sizes: "32x32" },
  ]);
});

// the fixture lost all 16 hreflang links: alternates.languages wasn't rendered. This covers a path-less
// metadataBase and plain /x URLs only; a base with a path and ./ URLs (Next resolves them differently) are
// covered separately by metadata URL resolution tests.
test("alternates.languages, media and types become rel=alternate links after the canonical, as Next.js renders them", () => {
  const { links } = metadataToHead({
    metadataBase: new URL("https://example.com"),
    alternates: {
      canonical: "/en/a",
      languages: { es: "/es/a", fr: "https://fr.example.com/a", de: null },
      media: { "only screen and (max-width: 600px)": "/m/a" },
      types: { "application/rss+xml": [{ url: "/feed.xml", title: "RSS" }] },
    },
  });
  assert.deepEqual(links, [
    { rel: "canonical", href: "https://example.com/en/a" },
    { rel: "alternate", hrefLang: "es", href: "https://example.com/es/a" },
    { rel: "alternate", hrefLang: "fr", href: "https://fr.example.com/a" },
    { rel: "alternate", media: "only screen and (max-width: 600px)", href: "https://example.com/m/a" },
    { rel: "alternate", type: "application/rss+xml", href: "https://example.com/feed.xml", title: "RSS" },
  ]);
});

test("a cookie set on a NextResponse is a Set-Cookie header", () => {
  const response = NextResponse.next();
  response.cookies.set("NEXT_LOCALE", "fr", { sameSite: "lax", maxAge: 60 });
  assert.deepEqual(response.headers.getSetCookie(), ["NEXT_LOCALE=fr; Path=/; Max-Age=60; SameSite=Lax"]);
});

test("a route wrapper preserves a Response and throws if the handler returned nothing", async () => {
  const response = new Response("ok");
  assert.equal(await appRouteResponse(() => response), response);
  await assert.rejects(appRouteResponse(() => undefined), /must return a Response/);
});

test("a route handler's thrown notFound ends the request with an empty 404, not a render or a 500", async () => {
  const { notFound, redirect } = await import("@tanstack/react-router");
  for (const run of [() => { throw notFound(); }, async () => { throw notFound(); }]) {
    const response = await appRouteResponse(run);
    assert.equal(response.status, 404);
    assert.equal(response.body, null);
  }
  const denied = new Response("denied", { status: 403 });
  assert.equal(await appRouteResponse(() => denied), denied);
  for (const error of [denied, redirect({ href: "/login" }), new Error("broken"), { isNotFound: "true" }, { status: 404 },
    Object.defineProperty(notFound(), "headers", { value: new Headers({ "cache-control": "private" }) }),
    notFound({ headers: { "cache-control": "private" } })]) {
    await assert.rejects(appRouteResponse(() => { throw error; }), thrown => thrown === error);
  }
  await assert.rejects(appRouteResponse(() => notFound()), /must return a Response/);
});

test("a route's explicit cookies win over earlier staged writes in the same Start event", async () => {
  const { createServerEntry, setCookie: nativeSet, getResponseHeaders } = await import("@tanstack/react-start/server");
  const { cookies } = await import("../stand-ins/next/headers.ts");
  type Store = Awaited<ReturnType<typeof cookies>>;
  const run = async (stage: (store: Store) => void, lines: string[], plainStart = false) => {
    let staged: string[] = [];
    const entry = createServerEntry({
      async fetch() {
        const handler = async () => {
          stage(await cookies());
          const headers = new Headers({ location: "/saved" });
          for (const line of lines) headers.append("set-cookie", line);
          return new Response(null, { status: 302, headers });
        };
        const result = plainStart ? await handler() : await appRouteResponse(handler);
        // createServerEntry alone leaves reconciliation to its caller. These are the lines Start will
        // apply over the raw response, by name, path and domain.
        staged = getResponseHeaders().getSetCookie();
        return result;
      },
    });
    const response = await entry.fetch(new Request("https://example.com/preferences"));
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/saved");
    assert.deepEqual(response.headers.getSetCookie(), lines);
    return staged;
  };
  const clear = ["theme.0=; Path=/; Max-Age=0", "theme.1=; Path=/; Max-Age=0"];
  assert.deepEqual(await run(store => {
    store.set("theme.0", "light", { path: "/" });
    store.set("theme.1", "compact", { path: "/" });
  }, clear), clear);
  const raw = ["theme=dark; Path=/"];
  const standalone = new Response(null, { headers: { "set-cookie": raw[0]! } });
  assert.equal(await appRouteResponse(() => standalone), standalone);
  assert.deepEqual(await run(store => store.delete("theme"), raw), raw);
  assert.deepEqual(await run(() => {}, [...clear, ...raw]), []);
  // At /preferences the browser defaults an omitted Path to /. The last line
  // must still be the route's, even if the framework treats these as distinct.
  const implicit = "theme=; Max-Age=0";
  assert.equal((await run(store => store.set("theme", "light", { path: "/" }), [implicit])).at(-1), implicit);
  const separate = await run(store => {
    store.set("theme", "light", { path: "/settings" });
    store.set("layout", "compact", { path: "/" });
  }, raw);
  assert.deepEqual(separate.sort(), ["theme=light; Path=/settings", "layout=compact; Path=/", ...raw].sort());
  const repeated = ["theme=dark; Path=/other", "theme=light; Path=/other; Secure"];
  assert.deepEqual(await run(store => store.set("theme", "light", { path: "/settings" }), repeated),
    ["theme=light; Path=/settings", ...repeated]);

  // Compare the same event without appRouteResponse, not a shim-derived expectation.
  const native = () => nativeSet("theme", "native", { path: "/" });
  const plain = await run(native, raw, true);
  assert.deepEqual(plain, ["theme=native; Path=/"]);
  assert.deepEqual(await run(native, raw), plain);
  const unrelated = (store: Store) => { native(); store.set("other", "staged", { path: "/" }); };
  assert.deepEqual(await run(unrelated, raw), await run(unrelated, raw, true));
  const mixed = await run(store => {
    store.set({ name: "choice", value: "shim", path: "/" });
    unrelated(store);
  }, [...raw, "choice=route; Path=/"]);
  assert.deepEqual(mixed, ["choice=route; Path=/", ...plain, "other=staged; Path=/"]);
  assert.deepEqual(await run(native, raw), plain);
});

test("viewport limits produce one explicit viewport value", () => {
  assert.ok(metadataToHead(null, { width: "device-width", minimumScale: 1, userScalable: false }).meta.some(
    (meta) => meta.name === "viewport" && meta.content === "width=device-width, initial-scale=1, minimum-scale=1, user-scalable=no",
  ));
});

test("partial viewport exports retain defaults and serialize the other Next viewport fields", () => {
  assert.deepEqual(metadataToHead(null, { maximumScale: 1 }).meta, [
    { name: "viewport", content: "width=device-width, initial-scale=1, maximum-scale=1" },
  ]);
  assert.deepEqual(metadataToHead(null, { height: "device-height", viewportFit: "cover", interactiveWidget: "resizes-content" }).meta, [
    { name: "viewport", content: "width=device-width, height=device-height, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" },
  ]);
  // A child without a viewport must not replace a parent viewport. The document owns the fallback.
  assert.deepEqual(metadataToHead(null).meta, []);
  assert.equal(DEFAULT_VIEWPORT.content, "width=device-width, initial-scale=1");
});

test("nextUrl.clone() is a copy the proxy can change", () => {
  const request = new NextRequest("https://example.com/en/about");
  const url = request.nextUrl.clone();
  url.pathname = "/fr/about";
  assert.equal(request.nextUrl.pathname, "/en/about");
});

test("a cookie the proxy sets reaches the route's request and the response", async () => {
  const proxy = () => {
    const response = NextResponse.next();
    response.cookies.set("NEXT_LOCALE", "fr");
    return response;
  };
  let seen: string | null = null;
  const response = await runNextPipeline(new Request("https://example.com/", { headers: { cookie: "a=1" } }), { config: {}, proxy }, (request) => {
    seen = request.headers.get("cookie");
    return new Response("ok", { headers: { "set-cookie": "b=2" } });
  });
  assert.equal(seen, "a=1; NEXT_LOCALE=fr");
  assert.deepEqual(response.headers.getSetCookie().sort(), ["NEXT_LOCALE=fr; Path=/", "b=2"]);
});

// The pipeline's internal request headers (stand-ins/next/internal-headers.ts) exist downstream only as the pipeline
// set them: a client's are removed where every request enters. A forged x-next-path-prefix made the router render
// /admin/users for GET /users after proxy.ts had checked /users (measured on a built app before this).
test("a client's internal request headers never reach proxy.ts, the router or a handler; the pipeline's own still do", async () => {
  const forwarded = {
    "x-forwarded-for": "192.0.2.10",
    "x-forwarded-host": "edge.example",
    "x-forwarded-port": "8443",
    "x-forwarded-proto": "https",
  };
  const forged = {
    ...forwarded,
    "x-next-path-prefix": "/admin",
    "X-Next-Original-Cookie": "session=forged",
    "x-middleware-rewrite": "https://example.com/admin",
    "x-middleware-request-x-user": "root",
    "x-next-to-start-page": "/admin/users",
    cookie: "a=1",
  };
  const internal = (headers: Headers) => [...headers.keys()].filter((key) => /^x-(next-path-prefix|next-original-cookie|middleware-|next-to-start-page)/.test(key));
  // No proxy: nothing internal is left, a duplicate or a comma list included.
  for (const headers of [new Headers(forged), new Headers([["x-next-path-prefix", "/admin"], ["x-next-path-prefix", "/x"], ["X-NEXT-PATH-PREFIX", "/admin, /y"]])]) {
    let seen: string[] = ["not called"];
    await runNextPipeline(new Request("https://example.com/users", { headers }), { config: {} }, (request) => {
      seen = internal(request.headers);
      return new Response("ok");
    });
    assert.deepEqual(seen, []);
  }
  // proxy.ts sees none either; what it passes on is its own.
  let proxySaw: string[] = ["not called"];
  let handled: Headers | undefined;
  await runNextPipeline(new Request("https://example.com/users", { headers: forged }), {
    config: {},
    proxy: (request: { headers: Headers }) => {
      proxySaw = internal(request.headers);
      for (const [key, value] of Object.entries(forwarded)) assert.equal(request.headers.get(key), value, key);
      return NextResponse.next();
    },
  }, (request) => {
    handled = request.headers;
    return new Response("ok");
  });
  assert.deepEqual(proxySaw, []);
  assert.deepEqual(internal(handled ?? new Headers()), []);
  assert.equal(handled?.get("cookie"), "a=1");
  for (const [key, value] of Object.entries(forwarded)) assert.equal(handled?.get(key), value, key);
  // A server function call keeps its page hint (the page check reads it as a claim), and loses the rest.
  let call: string[] = [];
  await runNextPipeline(new Request("https://example.com/_serverFn/abc", { method: "POST", headers: forged }), { config: {} }, (request) => {
    call = internal(request.headers);
    return new Response("ok");
  });
  assert.deepEqual(call, ["x-next-to-start-page"]);
});

test("a proxy rewrite under a prefix still gives the router its prefix, whatever prefix the client sent", async () => {
  const proxy = (request: { nextUrl: URL; url: string }) =>
    request.nextUrl.pathname.startsWith("/en/") ? NextResponse.next() : NextResponse.rewrite(new URL(`/en${request.nextUrl.pathname}`, request.url));
  let prefix: string | null = null;
  await runNextPipeline(new Request("https://example.com/users", { headers: { accept: "text/html", "x-next-path-prefix": "/admin" } }), { config: {}, proxy }, (request) => {
    prefix = request.headers.get("x-next-path-prefix");
    return new Response("ok");
  });
  assert.equal(prefix, "/en");
});

test("the pages API's original cookies are the request's own when proxy.ts set cookies, and absent when it set none, whatever the client sent", async () => {
  const run = async (setsCookie: boolean) => {
    let original: string | null = "not called";
    let cookie: string | null = null;
    const proxy = () => {
      const response = NextResponse.next();
      if (setsCookie) response.cookies.set("fromproxy", "1");
      return response;
    };
    await runNextPipeline(new Request("https://example.com/api/cookies", { headers: { cookie: "a=1", "x-next-original-cookie": "session=forged; a=2" } }), { config: {}, proxy }, (request) => {
      original = request.headers.get("x-next-original-cookie");
      cookie = request.headers.get("cookie");
      return new Response("ok");
    });
    return { original, cookie };
  };
  assert.deepEqual(await run(true), { original: "a=1", cookie: "a=1; fromproxy=1" });
  assert.deepEqual(await run(false), { original: null, cookie: "a=1" });
});

// has and missing as Next.js's matchHas reads them: what they match gives the destination its params.
test("next.config rules' has and missing match as Next.js's matchHas, and give the destination params", async () => {
  const rewrites = [
    { source: "/blog/:slug", destination: "/p/:slug/:lang/:tenant/:xlang", has: [{ type: "cookie" as const, key: "lang" }, { type: "host" as const, value: "(?<tenant>[a-z]+)\\.example\\.com" }, { type: "header" as const, key: "X-Lang" }] },
    { source: "/q", destination: "/q/:v", has: [{ type: "query" as const, key: "v", value: "(?<v>.*)" }] },
    { source: "/h", destination: "/h/:host", has: [{ type: "host" as const, value: "docs\\.example\\.com" }] },
    { source: "/m", destination: "/m-missing", missing: [{ type: "header" as const, key: "x-skip" }] },
    { source: "/go", destination: "/target/:v", has: [{ type: "query" as const, key: "v" }] },
    { source: "/label/%E6%9D%B1", destination: "/east" },
    { source: "/esc/%28x%29", destination: "/paren" },
  ];
  const run = async (path: string, headers: Record<string, string>, origin = "https://docs.example.com") => {
    let seen = "";
    await runNextPipeline(new Request(`${origin}${path}`, { headers }), { config: { rewrites: async () => ({ beforeFiles: rewrites }) } }, (request) => {
      seen = new URL(request.url).pathname;
      return new Response("ok");
    });
    return seen;
  };
  // A cookie's value decoded and unquoted (the first of its name), the host without its port, a header key's letters.
  assert.equal(await run("/blog/hi", { cookie: 'other=1; lang="fr%2DCA"; lang=en', "x-lang": "de" }, "https://Acme.example.com:3000"), "/p/hi/fr-CA/acme/de");
  // A query's last value; a host matched with no group is the host param.
  assert.equal(await run("/q?v=a&v=b", {}), "/q/b");
  assert.equal(await run("/h", {}), "/h/docs.example.com");
  // An empty value is no value: a has doesn't match it, and a missing isn't refused by it.
  assert.equal(await run("/blog/hi", { cookie: "lang=", "x-lang": "de" }, "https://acme.example.com"), "/blog/hi");
  assert.equal(await run("/m", { "x-skip": "" }), "/m-missing");
  assert.equal(await run("/m", { "x-skip": "1" }), "/m");
  // A repeated query key with no value pattern: its values, as path segments.
  assert.equal(await run("/go?v=one&v=two", {}), "/target/one/two");
  // A source with escapes matches the path as sent, as in Next.js (rules read the router's decoded path).
  assert.equal(await run("/label/%E6%9D%B1", {}), "/east");
  // An escape of a character the pattern syntax reads stays as written (and doesn't become a group).
  assert.equal(await run("/esc/x", {}), "/esc/x");
  // A header value filled with a non-ASCII param gets it as sent, escaped, as on Next.js (Headers.set threw).
  // Next.js 16.2, measured (macOS): a path param as the path was sent; a has param (query, header, cookie) decoded.
  const headerRules = async () => [
    { source: "/label/:name", headers: [{ key: "x-label", value: "n=:name" }] },
    { source: "/q", has: [{ type: "query" as const, key: "name" }], headers: [{ key: "x-label", value: "n=:name" }] },
    { source: "/h", has: [{ type: "header" as const, key: "x-name" }], headers: [{ key: "x-label", value: "n=:xname" }] },
    { source: "/c", has: [{ type: "cookie" as const, key: "name" }], headers: [{ key: "x-label", value: "n=:name" }] },
    { source: "/o", has: [{ type: "query" as const, key: "name", value: "(?<prefix>a)?b" }], headers: [{ key: "x-label", value: "ok" }] },
    { source: "/u", has: [{ type: "query" as const, key: "name", value: "(?<prefix>a)?b" }], headers: [{ key: "x-label", value: "n=:prefix" }] },
  ];
  const label = async (path: string, headers: Record<string, string> = {}) => {
    const response = await runNextPipeline(new Request(`https://example.com${path}`, { headers }), { config: { headers: headerRules } }, () => new Response("ok"));
    return [response.status, response.headers.get("x-label")];
  };
  for (const [path, headers, expected] of [
    ["/label/%E6%9D%B1", {}, "n=%E6%9D%B1"],
    ["/label/hello%20world", {}, "n=hello%20world"],
    ["/label/a+b", {}, "n=a+b"],
    ["/label/100%25", {}, "n=100%25"],
    ["/label/a%0Db", {}, "n=a%0Db"],
    ["/q?name=hello+world", {}, "n=hello world"],
    ["/q?name=hello%20world", {}, "n=hello world"],
    ["/q?name=a%2Bb", {}, "n=a+b"],
    ["/q?name=100%25", {}, "n=100%"],
    ["/h", { "x-name": "hello world" }, "n=hello world"],
    ["/h", { "x-name": "100%" }, "n=100%"],
    ["/c", { cookie: "name=hello%20world" }, "n=hello world"],
    // A control character in a has param: escaped, so it can't break the header (Next.js answers 500 here).
    ["/q?name=a%0Db", {}, "n=a%0Db"],
    ["/q?name=a%0Ab", {}, "n=a%0Ab"],
    ["/c", { cookie: "name=a%0Db" }, "n=a%0Db"],
    // An optional named group that took no part is no crash: a static header is set (Next.js: 200, ok).
    ["/o?name=b", {}, "ok"],
    ["/o?name=ab", {}, "ok"],
    ["/u?name=ab", {}, "n=a"],
    // Used while absent: empty here; Next.js 16.2 answers 500 (its compile throws on the missing param).
    ["/u?name=b", {}, "n="],
  ] as const)
    assert.deepEqual(await label(path, headers), [200, expected], path + JSON.stringify(headers));
  // A header whose name has a param in it isn't sent: Next.js 16.2 fills it from the request (measured: /k/abc with
  // x-:name sends x-abc; :name sends set-cookie, location, CSP, x-middleware-rewrite as the request says), which
  // lets a request choose the name. The rule's other headers are sent; a written name, reserved or not, is.
  const nameRules = async () => [
    { source: "/r/:name", headers: [{ key: ":name", value: "evil" }, { key: "x-written", value: "evil" }] },
    { source: "/k/:name", headers: [{ key: "x-:name", value: "evil" }] },
    { source: "/rq", has: [{ type: "query" as const, key: "n" }], headers: [{ key: ":n", value: "evil" }] },
    { source: "/rh", has: [{ type: "header" as const, key: "x-n" }], headers: [{ key: ":xn", value: "evil" }] },
    { source: "/rc", has: [{ type: "cookie" as const, key: "n" }], headers: [{ key: ":n", value: "evil" }] },
    { source: "/s", headers: [{ key: "Content-Security-Policy", value: "evil" }, { key: "x-frame-options", value: "evil" }] },
  ];
  const evil = async (path: string, headers: Record<string, string> = {}) => {
    const response = await runNextPipeline(new Request(`https://example.com${path}`, { headers }), { config: { headers: nameRules } }, () => new Response("ok"));
    return [response.status, [...response.headers].filter(([, value]) => value === "evil").map(([name]) => name)];
  };
  const warn = console.warn;
  const warnings: string[] = [];
  console.warn = (line: string) => warnings.push(line);
  try {
    for (const [path, headers, set] of [
      ["/r/set-cookie", {}, ["x-written"]], // Next.js: set-cookie, x-written
      ["/r/Location", {}, ["x-written"]], // Next.js: location, x-written
      ["/r/x-ok", {}, ["x-written"]], // Next.js: x-ok, x-written
      ["/k/abc", {}, []], // Next.js: x-abc
      ["/k/accel-redirect", {}, []], // Next.js: x-accel-redirect
      ["/rq?n=set-cookie", {}, []], // Next.js: set-cookie
      ["/rh", { "x-n": "Service-Worker-Allowed" }, []], // Next.js: service-worker-allowed
      ["/rc", { cookie: "n=location" }, []], // Next.js: location
      ["/s", {}, ["content-security-policy", "x-frame-options"]], // written by the rule's author: sent, as on Next.js
    ] as const)
      assert.deepEqual(await evil(path, headers), [200, set], path + JSON.stringify(headers));
    // One warning per rule and key, naming the source and the key as written: nothing from the request.
    assert.equal(warnings.filter((line) => line.includes('"/r/:name"')).length, 1);
    assert.ok(warnings.some((line) => line === '[next-to-start] next.config headers() rule for "/k/:name": the header "x-:name" isn\'t sent, because its name has a param in it (a request would choose the name). Write the name out.'));
    assert.ok(!warnings.some((line) => /set-cookie|accel|Service-Worker|location/i.test(line)), "no request text in a warning");
  } finally {
    console.warn = warn;
  }
});

test("a proxy rewrite passes only its selected request headers and hides the internal metadata", async () => {
  // Import a second evaluated server module like an RSC proxy and an SSR
  // request pipeline. The response object, not its headers, carries the override.
  const rsc: typeof import("../stand-ins/next/server-core.ts") =
    await import(new URL("../stand-ins/next/server-core.ts?rsc", import.meta.url).href);
  assert.notEqual(rsc.NextResponse, NextResponse);
  const original = new Request("https://example.com/start", {
    headers: { "x-original": "old", "x-unselected": "leave out" },
  });
  const forwarded = new Headers({ "x-selected": "kept" });
  const rewritten = rsc.NextResponse.rewrite("https://example.com/target", { request: { headers: forwarded } });
  assert.equal(rewritten.headers.get("x-middleware-override-headers"), "x-selected");
  const response = await runNextPipeline(original, { config: {}, proxy: () => rewritten }, (request) => {
    assert.equal(new URL(request.url).pathname, "/target");
    assert.deepEqual([...request.headers], [["x-selected", "kept"]]);
    return new Response("ok");
  });
  assert.equal(response.headers.get("x-middleware-override-headers"), null);
  await runNextPipeline(original, { config: {}, proxy: () => rewritten.clone() }, request => {
    assert.equal(request.headers.get("x-selected"), null, "copied response headers don't carry the override");
    return new Response("ok");
  });
});

test("proxy redirects use Next's status, relative same-origin Location and URL body", async () => {
  const request = new Request("https://example.com/devices/a");
  const run = (target: string, status: number) => runNextPipeline(request, {
    config: {},
    proxy: () => NextResponse.redirect(target, { status, headers: { "set-cookie": "a=b" } }),
  }, () => assert.fail("redirects must not render the route"));
  const response = await run("https://example.com/login?callback=/devices/a#form", 307);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), "/login?callback=/devices/a#form");
  assert.equal(response.headers.get("content-type"), null);
  assert.equal(response.headers.get("set-cookie"), "a=b");
  assert.equal(await response.text(), "/login?callback=/devices/a#form");
  const external = await run("https://other.example/login", 308);
  assert.equal(external.headers.get("location"), "https://other.example/login");
  assert.equal(external.headers.get("refresh"), "0;url=https://other.example/login");
  assert.equal(await external.text(), "https://other.example/login");
  assert.equal((await run("https://example.com//path", 302)).headers.get("location"), "https://example.com//path");
});

test("a proxy rewrite that prefixes the whole path keeps the URL and tells the router the prefix", async () => {
  let routed: Request | undefined;
  const seen: string[] = [];
  // An unprefixed path gets the locale, but only the source runs proxy.ts.
  const proxy = (request: InstanceType<typeof NextRequest>) => {
    seen.push(request.nextUrl.pathname);
    if (request.nextUrl.pathname.startsWith("/en/")) {
      const next = NextResponse.next();
      next.headers.set("content-language", request.nextUrl.pathname.slice(1, 3));
      return next;
    }
    const url = request.nextUrl.clone();
    url.pathname = `/en${url.pathname}`;
    const rewrite = NextResponse.rewrite(url);
    rewrite.headers.set("content-language", request.nextUrl.pathname.slice(1, 3));
    return rewrite;
  };
  const response = await runNextPipeline(new Request("https://example.com/about", { headers: { accept: "text/html" } }), { config: {}, proxy }, (request) => {
    routed = request;
    return new Response("ok");
  });
  assert.deepEqual(seen, ["/about"]);
  assert.equal(new URL(routed!.url).pathname, "/about");
  assert.equal(routed!.headers.get("x-next-path-prefix"), "/en");
  // The header was computed from the source path, not the locale prefix.
  assert.equal(response.headers.get("content-language"), "ab");
  assert.deepEqual(response.headers.getSetCookie(), ["__next_path_prefix=%2Fen; Path=/; SameSite=Lax"]);
});

test("a proxy rewrite continues after the proxy without starting another request", async () => {
  const calls: { path: string; search: string; fromFirst: string | null }[] = [];
  const proxy = (request: InstanceType<typeof NextRequest>) => {
    const seen = request.nextUrl.pathname;
    calls.push({ path: seen, search: request.nextUrl.search, fromFirst: request.headers.get("x-from-first") });
    const to = (path: string, init?: Parameters<typeof NextResponse.rewrite>[1]) => NextResponse.rewrite(new URL(path, request.url), init);
    const res = seen === "/about" ? to("/en/about")
      : seen === "/about-headers" ? to("/en/about", { request: { headers: new Headers({ "x-from-first": "yes" }) } })
      : seen === "/chain/a" ? to("/chain/b") : seen === "/chain/b" ? to("/chain/c")
      : seen === "/self" ? to("/self") : seen === "/grow" || seen.startsWith("/grow/") ? to(`${seen}/x`)
      : seen === "/to-hidden" ? to("/hidden/target")
      : seen === "/to-redirected" ? to("/redirected")
      : seen === "/query" ? to("/en/about?added=1")
      : seen === "/redir" ? NextResponse.redirect(new URL("/en/about", request.url))
      : NextResponse.next();
    const tag = seen.replaceAll("/", "_");
    res.headers.set("x-seen-path", seen);
    res.headers.set(`x-only${tag}`, "1");
    res.cookies.set(`c${tag}`, "1");
    return res;
  };
  const config = {
    headers: async () => [
      { source: "/en/about", headers: [{ key: "x-cfg", value: "target" }] },
      { source: "/about", headers: [{ key: "x-cfg", value: "source" }, { key: "x-cfg-source-only", value: "1" }] },
    ],
    redirects: async () => [{ source: "/redirected", destination: "/plain", permanent: false }],
  };
  const pipeline = { config, proxy, matcher: "/((?!_next|hidden).*)" };
  const route = async (path: string) => {
    calls.length = 0;
    let routed = "";
    const response = await runNextPipeline(new Request(`https://example.com${path}`), pipeline, (request) => {
      routed = new URL(request.url).pathname + new URL(request.url).search;
      return new Response("ok");
    });
    const headers = Object.fromEntries([...response.headers].filter(([key]) => key.startsWith("x-") || key === "location"));
    return { status: response.status, routed, headers, cookies: response.headers.getSetCookie().map((c) => c.split(";")[0]), calls: calls.map((c) => c.path) };
  };

  // A rewritten request keeps its source headers. A fresh request to the
  // destination runs both destination headers() and its own proxy.
  assert.deepEqual(await route("/about"), {
    status: 200, routed: "/about", calls: ["/about"],
    headers: { "x-cfg": "source", "x-cfg-source-only": "1", "x-only_about": "1", "x-seen-path": "/about" },
    cookies: ["c_about=1"],
  });
  assert.deepEqual(await route("/en/about"), {
    status: 200, routed: "/en/about", calls: ["/en/about"],
    headers: { "x-cfg": "target", "x-only_en_about": "1", "x-seen-path": "/en/about" }, cookies: ["c_en_about=1"],
  });
  await route("/about-headers");
  assert.deepEqual(calls.map((c) => c.fromFirst), [null]);
  assert.deepEqual((await route("/chain/a")).calls, ["/chain/a"]);
  assert.equal((await route("/chain/a")).routed, "/chain/b");
  const query = await route("/query?q=1");
  assert.deepEqual([query.routed, calls.map((c) => c.search)], ["/en/about?added=1", ["?q=1"]]);
  // Neither a destination matcher nor its config redirect reruns the earlier phases.
  assert.deepEqual((await route("/to-hidden")).calls, ["/to-hidden"]);
  const redirected = await route("/to-redirected");
  assert.deepEqual([redirected.status, redirected.routed, redirected.calls], [200, "/redirected", ["/to-redirected"]]);
  assert.equal((await route("/redirected")).headers.location, "/plain");
  const redirect = await route("/redir");
  assert.deepEqual([redirect.status, redirect.calls], [307, ["/redir"]]);
  // Re-entering a growing rewrite would never terminate.
  const grow = await route("/grow");
  assert.deepEqual([grow.status, grow.calls.length], [200, 1]);
  assert.equal((await route("/self")).status, 200, "a rewrite to the same URL is that URL's route");
});

test("a proxy rewrite to the site's root keeps the URL too", async () => {
  let routed: Request | undefined;
  const proxy = (request: InstanceType<typeof NextRequest>) => request.nextUrl.pathname.startsWith("/en")
    ? NextResponse.next()
    : NextResponse.rewrite(new URL(`/en${request.nextUrl.pathname}`, request.url));
  await runNextPipeline(new Request("https://example.com/", { headers: { accept: "text/html" } }), { config: {}, proxy }, (request) => {
    routed = request;
    return new Response("ok");
  });
  assert.equal(new URL(routed!.url).pathname, "/");
  assert.equal(routed!.headers.get("x-next-path-prefix"), "/en");
});

test("server function calls skip the proxy", async () => {
  let routed: Request | undefined;
  const proxy = () => NextResponse.rewrite(new URL("https://example.com/en/_serverFn/abc"));
  await runNextPipeline(new Request("https://example.com/_serverFn/abc", { method: "POST" }), { config: {}, proxy }, (request) => {
    routed = request;
    return new Response("ok");
  });
  assert.equal(new URL(routed!.url).pathname, "/_serverFn/abc");
});

test("only server function replies default to private, no-store, including refusals and redirects", async () => {
  const assetCache = "public, max-age=31536000, immutable";
  const rows = [
    { name: "loader GET", method: "GET", path: "/_serverFn/loader", reply: new Response("loader data") },
    { name: "action POST", method: "POST", path: "/_serverFn/action", reply: new Response("action result", { headers: { "Set-Cookie": "session=dummy" } }) },
    { name: "refused call", method: "POST", path: "/_serverFn/refused", reply: new Response("Forbidden", { status: 403 }) },
    { name: "redirect", method: "GET", path: "/_serverFn/redirect", reply: Response.redirect("https://example.com/login", 307) },
    { name: "unknown call", method: "GET", path: "/_serverFn/missing", reply: new Response("Server function info not found for missing", { status: 500 }), status: 404, body: "Server function not found" },
    { name: "explicit RPC policy", method: "GET", path: "/_serverFn/explicit", reply: new Response("explicit", { headers: { "Cache-Control": "no-store" } }), cache: "no-store" },
    { name: "hashed build asset", method: "GET", path: "/assets/app-Df1cWq74.js", reply: new Response("asset bytes", { headers: { "Cache-Control": assetCache } }), cache: assetCache },
    { name: "ordinary API", method: "GET", path: "/api/data", reply: new Response("api data"), cache: null },
  ];
  for (const { name, method, path, reply, status, body, cache } of rows) {
    const expectedBody = body ?? (reply.body === null ? null : await reply.clone().text());
    const response = await runNextPipeline(new Request(`https://example.com${path}`, { method }), { config: {} },
      (_request, mount, { nonce, rewrittenPage, verifiedSearch }) => {
        assert.deepEqual([mount, nonce, rewrittenPage, verifiedSearch], [undefined, undefined, undefined, undefined], name);
        return reply;
      });
    assert.equal(response.status, status ?? reply.status, name);
    assert.equal(response.headers.get("Cache-Control"), cache === undefined ? "private, no-store" : cache, name);
    assert.equal(response.headers.get("Location"), reply.headers.get("Location"), name);
    assert.deepEqual(response.headers.getSetCookie(), reply.headers.getSetCookie(), name);
    if (expectedBody === null) assert.equal(response.body, null, name);
    else assert.equal(await response.text(), expectedBody, name);
  }
});

test("headers() and cookies() can be read without await, as libraries written for Next.js 14 do", async () => {
  const { syncable } = await import("../stand-ins/next/syncable.ts");
  const headers = syncable(new Headers({ "x-id": "1" }));
  assert.equal(headers.get("x-id"), "1");
  assert.equal(new Request("https://example.com", { headers }).headers.get("x-id"), "1");
  assert.equal((await headers).get("x-id"), "1");
});

test("next/headers cookie writes accept both signatures and mark only their own request for refresh", async () => {
  const server = `data:text/javascript,${encodeURIComponent(`
    export const calls = [];
    export const setCookie = (...args) => calls.push(args);
    export const getCookies = () => ({});
    export const getRequestHeaders = () => ({});
    export const deleteCookie = (...args) => calls.push(args);
    let request;
    export const useRequest = () => { request = new Request("http://fixture.invalid"); };
    export const getRequest = () => request;
  `)}`;
  const guard = `data:text/javascript,${encodeURIComponent(`
    export const createServerOnlyFn = fn => fn;
    export const createIsomorphicFn = () => ({ server: fn => ({ client: () => fn }) });
  `)}`;
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "../stand-ins/next/headers.ts" || specifier === "../stand-ins/next/cache.ts" ||
          (specifier === "./cache" && context.parentURL?.endsWith("/headers.ts?mock"))) {
        return { url: next(specifier, context).url + "?mock", shortCircuit: true };
      }
      if (/\/stand-ins\/next\/(?:headers|cache)\.ts\?mock$/.test(context.parentURL ?? "")) {
        if (specifier === "@tanstack/react-start/server") return { url: server, shortCircuit: true };
        if (specifier === "@tanstack/react-start") return { url: guard, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
  try {
    const { cookies } = await import("../stand-ins/next/headers.ts");
    const { wasRevalidated } = await import("../stand-ins/next/cache.ts");
    const { calls, useRequest } = await import(server);
    useRequest();
    const store = await cookies();
    assert.equal(wasRevalidated(), false);
    store.set({ name: "choice", value: "yes", path: "/", httpOnly: true });
    assert.equal(wasRevalidated(), true);
    store.set("another", "no", { maxAge: 10 });
    useRequest();
    assert.equal(wasRevalidated(), false);
    (await cookies()).delete("choice");
    assert.equal(wasRevalidated(), true);
    assert.deepEqual(calls, [
      ["choice", "yes", { path: "/", httpOnly: true }],
      ["another", "no", { maxAge: 10 }],
      ["choice"],
    ]);
  } finally {
    hook.deregister();
  }
});

test("Next 16.2 applies a folder's opengraph-image only without an own images key", () => {
  // mergeStaticMetadata checks the current segment's own key before applying the file.
  const image = (openGraph: { images?: string }) => metadataToHead({ openGraph }, undefined, {
    openGraph: "/opengraph-image",
  }).meta.filter(m => m.property === "og:image");
  assert.deepEqual(image({ images: "/old.png" }), [{ property: "og:image", content: "/old.png" }]);
  assert.deepEqual(image({}), [{ property: "og:image", content: "/opengraph-image" }]);
});

test("a folder icon is a fallback, not a sibling of an authored apple-only list (Next 16.2)", () => {
  const { links } = metadataToHead({ icons: { apple: "/apple.png" } }, undefined, { icon: "/icon" });
  assert.deepEqual(links, [{ rel: "apple-touch-icon", href: "/apple.png" }]);
  assert.deepEqual(metadataToHead({}, undefined, { icon: "/icon" }).links, [{ rel: "icon", href: "/icon" }]);
});

test("a syncable keeps the status React's use() sets on the promise", async () => {
  const { syncable } = await import("../stand-ins/next/syncable.ts");
  const params = syncable({ slug: "intro" }) as Promise<{ slug: string }> & { slug: string; status?: string };
  params.status = "fulfilled";
  assert.equal(params.status, "fulfilled");
  assert.equal(params.slug, "intro");
  assert.deepEqual(await params, { slug: "intro" });
});

test("the server links a stylesheet under the name the client build wrote", () => {
  const plugin = clientStylesheetNames();
  const generateBundle = (environment: string, bundle: Record<string, unknown>) =>
    (plugin.generateBundle as { handler: Function }).handler.call({ environment: { name: environment } }, {}, bundle);
  generateBundle("client", { "assets/globals-client.css": { type: "asset", fileName: "assets/globals-client.css", originalFileNames: ["/app/globals.css"] } });
  const router = { type: "chunk", fileName: "assets/router.js", code: 'const css = "/assets/globals-server.css";' };
  generateBundle("ssr", { "assets/globals-server.css": { type: "asset", fileName: "assets/globals-server.css", originalFileNames: ["/app/globals.css"] }, "assets/router.js": router });
  assert.equal(router.code, 'const css = "/assets/globals-client.css";');
});

test("NextResponse.rewrite and next mark the response with Next.js's own headers, which a proxy's tests read", () => {
  assert.equal(NextResponse.rewrite(new URL("https://example.com/invite/abc")).headers.get("x-middleware-rewrite"), "https://example.com/invite/abc");
  assert.equal(NextResponse.next().headers.get("x-middleware-next"), "1");
});

test("the response to the browser carries none of the proxy's x-middleware headers", async () => {
  const proxy = () => NextResponse.rewrite(new URL("https://example.com/b"));
  const response = await runNextPipeline(new Request("https://example.com/a"), { config: {}, proxy }, (request) => new Response(new URL(request.url).pathname));
  assert.equal(await response.text(), "/b");
  assert.deepEqual([...response.headers.keys()].filter((key) => key.startsWith("x-middleware-")), []);
});

/** Status, Location and Refresh of the response to `path`, as a TLS proxy forwards it to the app over http. */
async function redirected(path: string, config: Parameters<typeof runNextPipeline>[1]["config"]) {
  const request = new Request(`http://app.internal:3000${path}`, { headers: { "x-forwarded-proto": "https", "x-forwarded-host": "example.com" } });
  const response = await runNextPipeline(request, { config }, () => new Response("page"));
  return [response.status, response.headers.get("location"), response.headers.get("refresh")];
}

test("a next.config redirect to a path sends that path as Location, with the request's query, not an http:// URL of the request", async () => {
  const redirects = () => [
    { source: "/agent", destination: "/", permanent: false },
    { source: "/old/:slug", destination: "/new/:slug?tab=a", permanent: true },
    { source: "/gone", destination: "/", statusCode: 301 },
  ];
  assert.deepEqual(await redirected("/agent", { redirects }), [307, "/", null]);
  assert.deepEqual(await redirected("/agent?ref=x&ref=y", { redirects }), [307, "/?ref=x&ref=y", null]);
  // The destination's own query wins; Next.js sends Refresh with a 308.
  assert.deepEqual(await redirected("/old/post?tab=b&page=2", { redirects }), [308, "/new/post?tab=a&page=2", "0;url=/new/post?tab=a&page=2"]);
  assert.deepEqual(await redirected("/gone", { redirects }), [301, "/", null]);
  assert.deepEqual(await redirected("/elsewhere", { redirects }), [200, null, null]);
});

test("a redirect to another origin keeps its absolute URL", async () => {
  const redirects = () => [{ source: "/docs/:path*", destination: "https://docs.example.org/:path*", permanent: false }];
  assert.deepEqual(await redirected("/docs/a/b?q=1", { redirects }), [307, "https://docs.example.org/a/b?q=1", null]);
});

test("config redirects omit an absent splat separator and do not infer a Content-Type", async () => {
  const config = { skipTrailingSlashRedirect: true, redirects: () => [
    { source: "/:locale(en|fr|)?/learn/:path*", destination: "https://docs.example.org/learn/:path*", permanent: false },
    { source: "/internal/:path*", destination: "/other/:path*/done", permanent: true },
    { source: "/fixed", destination: "/other/", permanent: false },
    { source: "/absolute/:path*", destination: "https://docs.example.org/:path*", permanent: false },
  ], headers: () => [{ source: "/fixed", headers: [{ key: "Content-Type", value: "application/x-example" }] }] };
  for (const [path, status, location, type] of [
    ["/en/learn", 307, "https://docs.example.org/learn", null],
    ["/en/learn/", 307, "https://docs.example.org/learn", null],
    ["/en/learn/a/b?q=1", 307, "https://docs.example.org/learn/a/b?q=1", null],
    ["/internal?q=1", 308, "/other/done?q=1", null],
    ["/fixed", 307, "/other/", "application/x-example"],
    ["/absolute?q=1", 307, "https://docs.example.org?q=1", null],
  ] as const) {
    const response = await runNextPipeline(new Request("http://app.internal" + path), { config }, () => assert.fail("redirect fell through"));
    assert.deepEqual([response.status, response.headers.get("location"), response.headers.get("content-type"), await response.text()],
      [status, location, type, location], path);
  }
});

test("config redirects keep existing query positions and an empty optional-splat destination", async () => {
  const config = { skipTrailingSlashRedirect: true, redirects: () => [
    { source: "/query/:rest*", destination: "/other/:rest*?key=first&key=second&extra=yes#anchor", permanent: true },
    { source: "/external/:rest*", destination: "https://example.invalid/:rest*?key=fixed", permanent: false },
    { source: "/optional/:rest*", destination: "/:rest*", permanent: false },
    { source: "/literal", destination: "/", permanent: false },
  ] };
  for (const [path, status, location] of [
    ["/query?page=2&key=old&page=3&filter=a+b", 308, "/other?page=2&page=3&key=first&key=second&filter=a%20b&extra=yes#anchor"],
    ["/query?z=0&2=b&1=a", 308, "/other?1=a&2=b&z=0&key=first&key=second&extra=yes#anchor"],
    ["/external?page=2", 307, "https://example.invalid?page=2&key=fixed"],
    ["/optional", 307, ""],
    ["/optional?q=1", 307, "?q=1"],
    ["/optional/a/b", 307, "/a/b"],
    ["/literal", 307, "/"],
  ] as const) {
    const response = await runNextPipeline(new Request("https://example.com" + path), { config }, () => assert.fail("redirect fell through"));
    assert.deepEqual([response.status, response.headers.get("location"), response.headers.get("refresh"), await response.text()],
      [status, location, status === 308 ? "0;url=" + location : null, location], path);
  }
});

test("a path Location can't become a scheme-relative URL through what a param matched", async () => {
  const redirects = () => [{ source: "/go/:rest(.*)", destination: "/:rest", permanent: false }];
  assert.deepEqual(await redirected("/go//evil.example/x", { redirects }), [307, "/evil.example/x", null]);
  assert.deepEqual(await redirected("/go/%5Cevil.example", { redirects }), [307, "/%5Cevil.example", null]);
});

test("with basePath, a redirect matches under it and a path destination goes under it, unless the rule sets basePath: false", async () => {
  const redirects = () => [
    { source: "/old", destination: "/new", permanent: false },
    { source: "/home", destination: "/", permanent: false },
    { source: "/legacy", destination: "/elsewhere", permanent: false, basePath: false as const },
  ];
  const config = { basePath: "/docs", redirects };
  assert.deepEqual(await redirected("/docs/old?x=1", config), [307, "/docs/new?x=1", null]);
  assert.deepEqual(await redirected("/docs/home", config), [307, "/docs", null]);
  assert.deepEqual(await redirected("/old", config), [404, null, null]);
  assert.deepEqual(await redirected("/legacy", config), [307, "/elsewhere", null]);
});

test("the request pipeline rejects an unmounted URL before invoking the router", async () => {
  const config = { basePath: "/docs" };
  const status = (path: string, trailingSlash = false) => runNextPipeline(
    new Request(`http://app.test${path}`),
    { config: { ...config, trailingSlash } },
    () => new Response("matched by Start"),
  );
  assert.equal((await status("/docs/x")).status, 200);
  assert.equal((await status("/docset/x")).status, 404);
  assert.equal((await status("/x/")).status, 308);
  assert.equal((await status("/x/", true)).status, 404);
  assert.equal((await status("/x", true)).headers.get("location"), "/x/");
});

test("basePath trailing slash handling looks for a dot only in the last segment", async () => {
  const config = { basePath: "/docs", trailingSlash: true };
  assert.deepEqual(await redirected("/docs/v1.2/guide?x=1", config), [
    308, "/docs/v1.2/guide/?x=1", "0;url=/docs/v1.2/guide/?x=1",
  ]);
  assert.deepEqual(await redirected("/docs/v1.2", config), [200, null, null]);
  assert.deepEqual(await redirected("/docs/.env", config), [200, null, null]);
  assert.deepEqual(await redirected("/docs/file.", config), [200, null, null]);
});

test("basePath slash helper matches the built fixture and handles long dot and slash runs", () => {
  const probes: Record<string, { url: string; location?: string }[]> = JSON.parse(
    readFileSync(new URL("./fixtures/runtime-parity/expected.json", import.meta.url), "utf8"),
  );
  const url = (path: string) => new URL(`https://example.test${path}`);
  const basePath = "/docs";
  for (const [mode, rows] of Object.entries(probes)) {
    for (const row of rows) {
      assert.equal(basePathSlashLocation(url(row.url), { basePath, trailingSlash: mode === "true" }),
        row.location ?? null, `trailingSlash=${mode} ${row.url}`);
    }
  }
  const config = { basePath, trailingSlash: true };
  const dots = ".".repeat(4096);
  const slashes = "/".repeat(4096);
  assert.equal(basePathSlashLocation(url(`/docs/${dots}`), config), null);
  assert.equal(basePathSlashLocation(url(`/docs/${dots}/child`), config), `/docs/${dots}/child/`);
  assert.equal(basePathSlashLocation(url(`/docs/${dots}/`), config), null);
  assert.equal(basePathSlashLocation(url(`/docs${slashes}x${slashes}`), { basePath }), `/docs${slashes}x`);
  assert.equal(basePathSlashLocation(url("/docs/file.svg/"), config), "/docs/file.svg");
  assert.equal(basePathSlashLocation(url("/docs/file.svg/"), config, true), null);
  assert.equal(basePathSlashLocation(url("/docs/.well-known/foo.svg/"), config), null);
  assert.equal(basePathSlashLocation(url("/docs/.well-known/verify"), config), null);
  assert.equal(basePathSlashLocation(url("/docs/x"), { ...config, skipTrailingSlashRedirect: true }), null);
});

test("vite dev loads on Node only the CommonJS packages that leave React, Next.js and Vite's conditions alone", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { dirname, join } = await import("node:path");
  const { commonJsOnlyPackages, devServer } = await import("../stand-ins/dev-server.ts");
  const app = mkdtempSync(join(tmpdir(), "dev-server-"));
  const pkg = (dir: string, json: object, files: Record<string, string> = { "index.js": "module.exports = {};" }) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify(json));
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
  };
  const dep = (name: string, json: object = {}, files?: Record<string, string>) => pkg(join(app, "node_modules", name), { name, ...json }, files);
  pkg(app, {
    dependencies: Object.fromEntries(
      ["cjs", "cjs-import-condition", "cjs-node-exports", "esm-subpath", "typeless-dual", "lexical-esm", "require-only", "esm", "module-field", "react-peer", "on-react-peer", "react-dev", "react-server-export", "server-only", "outer-marked"].map((name) => [name, "1"]),
    ),
  });
  dep("cjs", { dependencies: { "cjs-dep": "1" } }, { "index.js": "#!/usr/bin/env node\nif (false) return; module.exports = {};" });
  dep("cjs-dep");
  // An "import" condition pointing at CommonJS is still CommonJS.
  dep("cjs-import-condition", { exports: { ".": { import: "./index.js", require: "./index.js" } } });
  dep("cjs-node-exports", { main: "index.js", module: "esm.js", exports: {
    ".": { module: "./esm.js", default: "./index.js" }, "./http": { module: "./http.mjs", default: "./http.cjs" },
  } }, { "index.js": "module.exports = {};", "http.cjs": "module.exports = {};" });
  dep("typeless-dual", { main: "index.js", exports: { import: "./lib/esm/index.js", require: "./index.js" } }, {
    "index.js": "module.exports = {};",
    "lib/esm/index.js": 'export { value } from "./types/core";',
    "lib/esm/types/core.js": 'export const value = "ESM";',
  });
  dep("lexical-esm", {}, { "index.js": "const { require } = { require: 1 };" });
  dep("require-only", { exports: { require: "./index.js" } });
  dep("esm-subpath", { exports: { ".": "./index.js", "./http": { import: "./http.mjs", require: "./http.cjs" } } });
  dep("esm", { type: "module" });
  dep("module-field", { main: "index.js", module: "esm.js" });
  dep("react-peer", { peerDependencies: { react: "*" } });
  dep("on-react-peer", { dependencies: { "react-peer": "1" } });
  dep("react-dev", { devDependencies: { "@testing-library/preact": "*" } });
  dep("react-server-export", { exports: { ".": { "react-server": "./empty.js", default: "./index.js" } } });
  dep("server-only");
  dep("inner-marked", { dependencies: { "server-only": "1" } }, { "index.js": `require("server-only"); module.exports = {};` });
  dep("outer-marked", { dependencies: { "inner-marked": "1" } });
  // A nested copy that is ESM keeps the name in Vite.
  pkg(join(app, "node_modules", "esm", "node_modules", "cjs-dep"), { name: "cjs-dep", type: "module" });
  writeFileSync(join(app, "node_modules", "esm", "package.json"), JSON.stringify({ name: "esm", type: "module", dependencies: { "cjs-dep": "1" } }));
  assert.deepEqual(commonJsOnlyPackages(app, ["server-only"]).sort(), ["cjs", "cjs-import-condition", "cjs-node-exports"]);
  const plugin = devServer({ appDir: app, replacedModules: ["server-only"], nextPeers: ["next-peer"] })
    .find(entry => entry.name === "next-to-start:dev-nitro-next-peers");
  const config = plugin?.configEnvironment;
  assert.equal(typeof config, "function");
  assert.deepEqual((config as (name: string) => unknown)("rsc"), { resolve: { noExternal: ["inner-marked", "outer-marked"] } });
  assert.deepEqual((config as (name: string) => unknown)("nitro"), { resolve: { noExternal: ["next-peer", "inner-marked", "outer-marked"] } });
  const logged: string[] = [];
  const resolved = plugin?.configResolved as (config: { logger: { info(message: string): void } }) => void;
  resolved({ logger: { info: message => logged.push(message) } });
  assert.deepEqual(logged, ["[next-to-start] Dev packages that depend on remapped modules: inner-marked, outer-marked"]);
});

test("a layout's title template applies to the titles below it, as in Next.js, and not to its own default or an absolute title", () => {
  const root = metadataToHead({ title: { default: "Site", template: "%s | Site" } });
  const matches = (...heads: unknown[]) => heads.map((head, i) => ({ id: String(i), loaderData: { head } }));
  const titleOf = (head: { meta: Record<string, string>[] }) => head.meta.find((tag) => "title" in tag)?.title;
  assert.equal(titleOf(routeHead(root, { matches: matches(root), match: { id: "0" } })), "Site");
  const about = metadataToHead({ title: "About" });
  assert.equal(titleOf(routeHead(about, { matches: matches(root, about), match: { id: "1" } })), "About | Site");
  const absolute = metadataToHead({ title: { absolute: "Home page" } });
  assert.equal(titleOf(routeHead(absolute, { matches: matches(root, absolute), match: { id: "1" } })), "Home page");
  // An explicitly empty default is distinct from absent metadata, including on a layout guard.
  const blank = metadataToHead({ title: { default: "", template: "%s - Group" } });
  assert.equal(titleOf(routeHead(blank, { matches: matches(root, blank), match: { id: "1" } })), " | Site");
  assert.equal(titleOf(routeHead(root, {
    matches: matches(root),
    match: { id: "0", error: { isNotFound: true, data: { notFoundHead: blank } } },
  })), " | Site");
  const noTitle = metadataToHead({});
  assert.equal(titleOf(routeHead(noTitle, { matches: matches(root, noTitle), match: { id: "1" } })), undefined);
  // The nearest template wins.
  const blog = metadataToHead({ title: { default: "Blog", template: "%s - Blog" } });
  const post = metadataToHead({ title: "Hello" });
  assert.equal(titleOf(routeHead(blog, { matches: matches(root, blog, post), match: { id: "1" } })), "Blog | Site");
  assert.equal(titleOf(routeHead(post, { matches: matches(root, blog, post), match: { id: "2" } })), "Hello - Blog");
});

test("no stand-in uses a non-null assertion, which apps' lint configs (no-non-null-assertion) reject", async () => {
  const ts = (await import("typescript")).default;
  const { readdirSync, readFileSync } = await import("node:fs");
  const dir = new URL("../stand-ins/", import.meta.url);
  const found: string[] = [];
  for (const file of readdirSync(dir, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(file)) continue;
    const source = ts.createSourceFile(file, readFileSync(new URL(file, dir), "utf8"), ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node: import("typescript").Node): void => {
      if (ts.isNonNullExpression(node)) found.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(found, []);
});

/**
 * A stand-in for the app's router in these tests: route ids and full paths, matched with the router's
 * precedence (static, then a param, then a splat), `**` when nothing matches exactly. The real router
 * decides in the app; tests/built-apps.test.ts checks overlapping routes against it.
 */
function testRouter(routes: Record<string, string>) {
  const pattern = (fullPath: string) => fullPath.split("/").filter(Boolean);
  const parents = (id: string) => Object.keys(routes).filter((other) => other !== id && (other === "__root__" || id.startsWith(other.replace(/\/$/, "") + "/") || (other.endsWith("/route") && id.startsWith(other.slice(0, -6)))));
  const score = (parts: string[]) => parts.map((p) => (p === "$" ? 0 : p.startsWith("$") ? 1 : 2));
  return {
    // Marked as the migration marks page routes (staticData.nextToStartPage: "splat" for a required catch-all).
    routesById: Object.fromEntries(Object.entries(routes).map(([id, fullPath]) => [id, {
      fullPath,
      ...(id.endsWith("/$") ? { options: { staticData: { nextToStartPage: "splat" } } } : id.endsWith("/") ? { options: { staticData: { nextToStartPage: true } } } : {}),
    }])),
    getMatchedRoutes(pathname: string) {
      const path = pathname.split("/").filter(Boolean).map((p) => decodeURIComponent(p));
      let best: { id: string; params: Record<string, string>; score: number[] } | null = null;
      for (const [id, fullPath] of Object.entries(routes)) {
        if (!id.endsWith("/") && !id.endsWith("/$") && id !== "/$slug/") continue; // pages only
        const parts = pattern(fullPath);
        const params: Record<string, string> = {};
        let ok = true;
        for (let i = 0; i < parts.length && ok; i++) {
          const part = parts[i]!;
          if (part === "$") { params._splat = path.slice(i).join("/"); params["*"] = params._splat; ok = path.length > i; break; }
          if (part.startsWith("$")) { if (path[i]) params[part.slice(1)] = path[i]!; else ok = false; }
          else if (path[i] !== part) ok = false;
          if (i === parts.length - 1 && part !== "$" && path.length !== parts.length) ok = false;
        }
        if (!parts.length && path.length) ok = false;
        const s = score(parts);
        if (ok && (!best || s.join() > best.score.join())) best = { id, params, score: s };
      }
      if (!best) return [[{ id: "__root__" }], { "**": pathname }, undefined] as const;
      return [[{ id: "__root__" }, ...parents(best.id).filter((p) => p !== "__root__").map((id) => ({ id })), { id: best.id }], best.params, { id: best.id }] as const;
    },
    buildLocation({ to, params }: { to: string; params: Record<string, string> }) {
      return { pathname: "/" + pattern(to).map((part) => (part === "$" ? (params._splat ?? "").split("/").map(encodeURIComponent).join("/") : part.startsWith("$") ? encodeURIComponent(params[part.slice(1)] ?? "") : part)).join("/") };
    },
  };
}

test("server function calls: the checks run for a URL the app's router says the function serves; an action only for a page that includes it", async () => {
  // The location the browser sends counts only when
  // the app's router matches it exactly to routes that include the function, with the call's params; a
  // route's URL built from params must come back to the same route; client internal headers are dropped.
  const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
  const { pageChecks, withPageHeaders, refusalDetail } = await import("../stand-ins/next/request.ts");
  // A refusal: the client's message names nothing of the app (no file, action or route); why is on the
  // server, in the refusal's detail.
  const refused = (why: RegExp) => (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, /^(Server action not found|This request isn't allowed from the page it came from)$/);
    assert.deepEqual(Object.getOwnPropertyNames(error).sort(), ["message", "stack"], "nothing else for the client's copy of the error");
    assert.match(refusalDetail(error) ?? "", why);
    return true;
  };
  const seen: { path: string; method: string; pathname: string | null; subrequest: string | null }[] = [];
  const proxy = (request: InstanceType<typeof NextRequest>) => {
    const url = new URL(request.url);
    seen.push({ path: url.pathname + url.search, method: request.method, pathname: request.headers.get("x-pathname"), subrequest: request.headers.get("x-middleware-subrequest") });
    if (url.pathname.startsWith("/admin") && !request.cookies.get("role")) return NextResponse.redirect(new URL(`/login?redirect=${encodeURIComponent(url.pathname + url.search)}`, request.url));
    if (url.pathname === "/forbidden") return new Response("no", { status: 403 });
    const headers = new Headers(request.headers);
    headers.set("x-pathname", url.pathname + url.search);
    const response = NextResponse.next({ request: { headers } });
    response.cookies.set("visited", "1");
    return response;
  };
  const router = testRouter({
    __root__: "/", "/_protected": "/", "/_protected/settings/": "/settings/", "/_protected/admin/users/": "/admin/users/",
    "/_protected/organizations/$orgSlug/settings/": "/organizations/$orgSlug/settings/", "/public/": "/public/", "/self/": "/self/",
    "/docs/$slug/": "/docs/$slug/", "/docs/$": "/docs/$", "/old/": "/old/", "/forbidden/": "/forbidden/",
  });
  const files: Record<string, string> = {
    "src/routes/__root.tsx": "__root__", "src/routes/_protected/route.tsx": "/_protected", "src/routes/_protected/settings/index.tsx": "/_protected/settings/",
    "src/routes/_protected/admin/users/index.tsx": "/_protected/admin/users/", "src/routes/_protected/organizations/$orgSlug/settings/index.tsx": "/_protected/organizations/$orgSlug/settings/",
    "src/routes/public/index.tsx": "/public/", "src/routes/self/index.tsx": "/self/", "src/routes/docs/$slug/index.tsx": "/docs/$slug/", "src/routes/docs/$.tsx": "/docs/$",
    "src/routes/old/index.tsx": "/old/", "src/routes/forbidden/index.tsx": "/forbidden/",
  };
  const install = (map: unknown) => ((globalThis as { __nextToStartServerFunctionPages?: unknown }).__nextToStartServerFunctionPages = map);
  install({
    routes: files,
    actions: {
      "app/shared-actions.ts#sharedAction$fn": ["src/routes/_protected/admin/users/index.tsx", "src/routes/public/index.tsx"],
      "app/shared-actions.ts#adminOnly$fn": ["src/routes/_protected/admin/users/index.tsx"],
      "app/layout-actions.ts#save$fn": ["src/routes/_protected/route.tsx"],
      "app/orphan.ts#unused$fn": [],
    },
  });
  // serverAction() marks these at runtime (src/start/actions.ts): that, not a name, makes a function an action.
  const marked = ((globalThis as { __nextToStartActionIds?: Set<string> }).__nextToStartActionIds ??= new Set<string>());
  for (const id of ["shared", "adminOnly", "save", "unused", "added", "feedback"]) marked.add(`id-${id}`);
  const rpc = "http://app.test/_serverFn/abc?payload=1";
  const pipeline = (config: object, withProxy = true) =>
    runNextPipeline(new Request(rpc), { config: { redirects: async () => [{ source: "/old", destination: "/new", permanent: false }], ...config }, ...(withProxy ? { proxy: proxy as never } : {}) }, () => new Response("fn"));
  await pipeline({});
  const check = (hint: string | null, filename: string, params: Record<string, string> = {}, more: { name?: string; id?: string; method?: string; headers?: Record<string, string> } = {}) =>
    pageChecks(new Request(rpc, { method: more.method ?? "GET", headers: { ...(hint === null ? {} : { [PAGE_LOCATION_HEADER]: hint }), cookie: "session=s", ...more.headers } }), { id: more.id, filename, name: more.name, params, router });
  const pathname = async (...args: Parameters<typeof check>) => (await check(...args)).headers.get("x-pathname");

  // The protected layout's guard, on a client navigation to /settings?tab=general: the router says that
  // page is under this layout, so the checks run for it, and the guard's x-pathname is the page.
  const layout = "src/routes/_protected/route.tsx";
  const settings = await check("/settings?tab=general", layout);
  assert.equal(settings.headers.get("x-pathname"), "/settings?tab=general");
  assert.equal(settings.headers.get(PAGE_LOCATION_HEADER), null);
  assert.match(settings.responseHeaders.get("set-cookie") ?? "", /visited=1/);
  // A page outside this layout, or a URL no route serves, doesn't count: the layout's own URL would, but
  // no page of these routes is at "/" under it, so the call is refused.
  for (const hint of ["/public", "/settings/extra", "/settingsx", "//evil.example/settings", "/%2F%2Fevil.example", null])
    await assert.rejects(check(hint, layout), refused(/params don't name a URL/), String(hint));
  // The admin page's loader: a hint for another page changes nothing; proxy.ts runs for /admin/users.
  const admin = "src/routes/_protected/admin/users/index.tsx";
  for (const hint of [null, "/settings", "/public", "/admin/other"])
    assert.equal((await check(hint, admin)).redirect, "307 /login?redirect=%2Fadmin%2Fusers", String(hint));
  assert.equal((await check("/admin/users?x=1", admin)).redirect, "307 /login?redirect=%2Fadmin%2Fusers%3Fx%3D1");
  // The page named with other params than the call's isn't the call's page.
  const org = "src/routes/_protected/organizations/$orgSlug/settings/index.tsx";
  assert.equal(await pathname("/organizations/mine/settings?tab=1", org, { orgSlug: "theirs" }), "/organizations/theirs/settings");
  assert.equal(await pathname("/organizations/theirs/settings?tab=1", org, { orgSlug: "theirs" }), "/organizations/theirs/settings?tab=1");
  // Overlapping routes: the router gives /docs/intro to $slug, so it isn't the catch-all's page, and the
  // catch-all called with params naming it is refused.
  const slug = "src/routes/docs/$slug/index.tsx";
  const splat = "src/routes/docs/$.tsx";
  assert.equal(await pathname("/docs/intro", slug, { slug: "intro" }), "/docs/intro");
  await assert.rejects(check("/docs/intro", splat, { _splat: "intro" }), refused(/params don't name a URL/));
  assert.equal(await pathname("/docs/a/b", splat, { _splat: "a/b" }), "/docs/a/b");
  // Params that don't come back to the same route are refused: .., encoded slash, empty, a dot segment.
  for (const params of [{ _splat: "../admin/users" }, { _splat: "a/../../admin" }])
    await assert.rejects(check(null, splat, params), refused(/params don't name a URL/), params._splat);
  for (const params of [{ orgSlug: "" }, { orgSlug: ".." }])
    await assert.rejects(check(null, org, params), refused(/params don't name a URL/), params.orgSlug);
  // A slash, ? or # inside a param stays encoded in that one segment: the same route, as proxy.ts sees it.
  assert.equal(await pathname(null, org, { orgSlug: "a/b" }), "/organizations/a%2Fb/settings");
  assert.equal(await pathname(null, org, { orgSlug: "a?b#c" }), "/organizations/a%3Fb%23c/settings");
  assert.equal((await check("/old", "src/routes/old/index.tsx")).redirect, "307 /new");
  assert.equal((await check(null, "src/routes/forbidden/index.tsx")).redirect, "reload /forbidden");

  // Actions: only for a page whose routes include that action, with that page's rules and the call's method.
  const post = { method: "POST" };
  seen.length = 0;
  assert.equal(await pathname("/public?x=1", "app/shared-actions.ts", {}, { ...post, name: "sharedAction$fn", id: "id-shared" }), "/public?x=1");
  assert.equal(seen.at(-1)?.method, "POST");
  assert.equal((await check("/admin/users", "app/shared-actions.ts", {}, { ...post, name: "sharedAction$fn", id: "id-shared" })).redirect, "307 /login?redirect=%2Fadmin%2Fusers");
  for (const hint of [null, "/self", "/", "//evil.example/public", "/public/extra"])
    await assert.rejects(check(hint, "app/shared-actions.ts", {}, { ...post, name: "sharedAction$fn", id: "id-shared" }), refused(/isn't part of the page this call came from/), String(hint));
  await assert.rejects(check("/public", "app/shared-actions.ts", {}, { ...post, name: "adminOnly$fn", id: "id-adminOnly" }), refused(/isn't part of the page this call came from/));
  assert.equal(await pathname("/settings", "app/layout-actions.ts", {}, { ...post, name: "save$fn", id: "id-save" }), "/settings");
  await assert.rejects(check("/public", "app/layout-actions.ts", {}, { ...post, name: "save$fn", id: "id-save" }), refused(/isn't part of the page this call came from/));
  await assert.rejects(check("/public", "app/orphan.ts", {}, { ...post, name: "unused$fn", id: "id-unused" }), refused(/isn't part of the page this call came from/));
  // An action the map doesn't know, and any action when there is no map: never runs.
  await assert.rejects(check("/public", "app/new.ts", {}, { ...post, name: "added$fn", id: "id-added" }), refused(/isn't part of the page this call came from/));
  install(undefined);
  await assert.rejects(check("/public", "app/shared-actions.ts", {}, { ...post, name: "sharedAction$fn", id: "id-shared" }), refused(/no map of which pages include each server action/));
  // A URL no page matches renders the root layout (and the not-found UI), as under Next.js: the root
  // layout's actions run there, under proxy.ts for that URL; a page's or a deeper layout's don't.
  install({
    routes: files,
    actions: {
      "app/header-actions.ts#feedback$fn": ["src/routes/__root.tsx"],
      "app/shared-actions.ts#sharedAction$fn": ["src/routes/public/index.tsx"],
      "app/layout-actions.ts#save$fn": ["src/routes/_protected/route.tsx"],
    },
  });
  const rootAction = { ...post, name: "feedback$fn", id: "id-feedback" };
  for (const hint of ["/nope", "/public/extra", "/settings/nope?x=1"]) assert.equal(await pathname(hint, "app/header-actions.ts", {}, rootAction), hint, hint);
  assert.equal(await pathname("/public", "app/header-actions.ts", {}, rootAction), "/public");
  assert.equal((await check("/admin/nope", "app/header-actions.ts", {}, rootAction)).redirect, "307 /login?redirect=%2Fadmin%2Fnope");
  for (const hint of [null, "//evil.example/nope", "https://evil.example/nope"])
    await assert.rejects(check(hint, "app/header-actions.ts", {}, rootAction), refused(/isn't part of the page/), String(hint));
  await assert.rejects(check("/nope", "app/shared-actions.ts", {}, { ...post, name: "sharedAction$fn", id: "id-shared" }), refused(/isn't part of the page this call came from \(\/nope\)/));
  await assert.rejects(check("/settings/nope", "app/layout-actions.ts", {}, { ...post, name: "save$fn", id: "id-save" }), refused(/isn't part of the page/));
  install({ routes: files, actions: {} });
  // An ordinary server function (not marked, whatever its name) runs proxy.ts for its own URL.
  assert.equal(await pathname("/public", "app/other.ts", {}, { name: "loadThing" }), "/_serverFn/abc?payload=1");
  assert.equal(await pathname("/public", "app/other.ts", {}, { name: "looksLike$fn", id: "id-ordinary" }), "/_serverFn/abc?payload=1");

  // headers() and proxy.ts never get the location or a client's x-middleware-* and x-pathname.
  seen.length = 0;
  const forged = { headers: { "x-pathname": "/admin", "x-middleware-subrequest": "proxy" } };
  await check(null, "src/routes/public/index.tsx", {}, forged);
  assert.deepEqual([seen[0]?.pathname, seen[0]?.subrequest], [null, null]);
  await pipeline({}, false);
  const bare = await check("/settings", layout, {}, forged);
  assert.deepEqual([bare.headers.get(PAGE_LOCATION_HEADER), bare.headers.get("x-pathname"), bare.headers.get("x-middleware-subrequest")], [null, null, null]);
  const store = () => (globalThis as { __nextToStartPageHeaders?: { getStore(): Headers | undefined } }).__nextToStartPageHeaders?.getStore();
  assert.equal(withPageHeaders(settings.headers, () => store()?.get("x-pathname")), "/settings?tab=general");
  // basePath: the URL the checks run for carries it.
  await pipeline({ basePath: "/app" });
  assert.equal(await pathname("/app/settings?tab=1", "src/routes/_protected/settings/index.tsx"), "/app/settings?tab=1");
  assert.equal(await pathname(null, "src/routes/_protected/settings/index.tsx"), "/app/settings");
  // A page request: a client's x-middleware-* never reaches proxy.ts; what proxy.ts sets reaches the page.
  seen.length = 0;
  let pageHeaders: Headers | null = null;
  await runNextPipeline(new Request("http://app.test/public", { headers: { "x-middleware-subrequest": "proxy:proxy", "x-middleware-rewrite": "/admin" } }), { config: {}, proxy: proxy as never }, (request) => {
    pageHeaders = request.headers;
    return new Response("page");
  });
  assert.deepEqual([seen[0]?.subrequest, pageHeaders!.get("x-middleware-subrequest"), pageHeaders!.get("x-pathname")], [null, null, "/public"]);
  // A route file's function is one whatever the map says: without its route id, or without a map, refused
  // (otherwise it fell through to an ordinary function and returned the page's data).
  await pipeline({});
  install({ routes: {}, actions: {} });
  await assert.rejects(check("/public", "src/routes/public/index.tsx"), refused(/no route id/));
  install(undefined);
  await assert.rejects(check("/public", "src/routes/public/index.tsx"), refused(/no route id/));
  install({ routes: files, actions: { "app/shared-actions.ts#sharedAction$fn": ["src/routes/public/index.tsx"] } });
  // The rules run for the URL the router builds for its match, not the hint as spelled: with a router that
  // matched case-insensitively, /ADMIN/users is still checked as /admin/users.
  const loose = testRouter({ __root__: "/", "/_protected": "/", "/_protected/admin/users/": "/admin/users/", "/public/": "/public/" });
  const looseMatch = loose.getMatchedRoutes;
  loose.getMatchedRoutes = (pathname: string) => looseMatch(pathname.toLowerCase());
  const loosely = (hint: string, filename: string, more: { name?: string; id?: string; method?: string } = {}) =>
    pageChecks(new Request(rpc, { method: more.method ?? "GET", headers: { [PAGE_LOCATION_HEADER]: hint } }), { id: more.id, filename, name: more.name, params: {}, router: loose });
  for (const hint of ["/ADMIN/users", "/Admin/Users?x=1"])
    assert.match((await loosely(hint, admin)).redirect ?? "", /^307 \/login\?redirect=%2Fadmin%2Fusers/, hint);
  assert.equal((await loosely("/PUBLIC?q=1", "app/shared-actions.ts", { method: "POST", name: "sharedAction$fn", id: "id-shared" })).headers.get("x-pathname"), "/public?q=1");
  // A server function in a file the router ignores (src/routes/.../-data.ts): only for a page whose routes
  // import it, with that page's rules; refused for other pages, and without the map's rules.
  install({ routes: files, actions: {}, helpers: { "src/routes/_protected/admin/users/-data.ts": ["src/routes/_protected/admin/users/index.tsx"] }, ignore: { prefix: "-", pattern: null } });
  const helperFile = "src/routes/_protected/admin/users/-data.ts";
  assert.equal((await check("/admin/users", helperFile, {}, { name: "loadHelper" })).redirect, "307 /login?redirect=%2Fadmin%2Fusers");
  for (const hint of [null, "/public", "/settings"])
    await assert.rejects(check(hint, helperFile, {}, { name: "loadHelper" }), refused(/isn't part of the page this call came from/), String(hint));
  install({ routes: files, actions: {} });
  await assert.rejects(check("/admin/users", helperFile, {}, { name: "loadHelper" }), refused(/no route id/));
  // A function in a route file the map lists outside src/routes is a route function, not an ordinary one.
  install({ routes: { ...files, "app-routes/admin/users/index.tsx": "/_protected/admin/users/" }, actions: {} });
  assert.equal((await check("/admin/users", "app-routes/admin/users/index.tsx")).redirect, "307 /login?redirect=%2Fadmin%2Fusers");
  assert.equal((await check(null, "app-routes/admin/users/index.tsx")).redirect, "307 /login?redirect=%2Fadmin%2Fusers");
  install({ routes: files, actions: {} });
  // A function id the server doesn't have answers 404, as Next.js answers an unknown action.
  const unknown = await runNextPipeline(new Request(rpc, { method: "POST" }), { config: {} }, () => new Response(JSON.stringify({ message: "Server function info not found for abc" }), { status: 500 }));
  assert.equal(unknown.status, 404);
  install(undefined);
});

test("the build's map of which pages include each server action reads parsed imports through barrels, re-exports, import(), layouts, Client Components and workspace packages", async () => {
  // The map went stale after migration, was per module, missed a
  // workspace package, and read import names with a regex (an inline comment emptied a page's list).
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { dirname, join, resolve } = await import("node:path");
  const { parseAst } = await import("rolldown/parseAst");
  const { serverFunctionPages } = await import("../stand-ins/server-function-pages.ts");
  const root = mkdtempSync(join(tmpdir(), "fn-pages-"));
  const app = join(root, "app");
  const action = (name: string) => `export const ${name} = serverAction<typeof ${name}$action>(${name}$fn, 1, ${name}$action);\n`;
  const route = (id: string, page: string) => `import { createFileRoute } from "@tanstack/react-router";\nimport Page from "${page}";\nexport const Route = createFileRoute("${id}")({ component: Page });\n`;
  const sources: Record<string, string> = {
    "app/app/actions.ts": action("shared") + action("adminOnly") + action("first") + action("second") + action("third") + action("fourth") + action("fifth") + action("sixth") +
      // An export with a type annotation: still an action (a regex missed it, and it ran everywhere).
      "export const typed: (from: string) => Promise<string> = serverAction(typed$fn, 1, typed$action);\n",
    "app/app/layout-actions.ts": action("save"),
    // the fixture's shape: a "use server" module that also exports types, imported elsewhere without `type`
    // (TypeScript erases those imports): a type alias, an interface, a declare, `export { type X }`, a type
    // re-export; plus an enum and a const, which are values, not actions.
    "app/app/flags.ts": action("getFlags") +
      "export type Flags = Awaited<ReturnType<typeof getFlags>>;\nexport interface FlagShape { on: boolean }\nexport declare const ambient: string;\n" +
      "type Local = { a: 1 };\nexport { type Local };\nexport type { Receipt } from \"./receipt-types\";\n" +
      "export enum Mode { A, B }\nexport const LIMIT = 3;\n",
    "app/app/receipt-types.ts": "export type Receipt = { total: number };\n",
    "app/app/flags-barrel.ts": "export { Flags, Receipt } from \"./flags\";\n",
    // A Server Component page, a Client Component and another action module import them without `type`.
    "app/app/flags/page.tsx": "import { getFlags, Flags, FlagShape, ambient, Local, Receipt, Mode, LIMIT } from \"../flags\";\nimport { FlagsForm } from \"../flags-form\";\nexport default function Page() { return [getFlags, FlagsForm, Mode, LIMIT] as unknown as Flags & FlagShape & Local & Receipt & typeof ambient; }\n",
    "app/app/flags-form.tsx": "\"use client\";\nimport { Flags, Receipt } from \"./flags-barrel\";\nimport { Flags as F2 } from \"./flags\";\nexport function FlagsForm(props: { flags: Flags; f2: F2; receipt: Receipt }) { return props; }\n",
    "app/app/more-flags.ts": action("useFlags") + "import { Flags } from \"./flags\";\nexport type More = Flags;\n",
    "app/src/routes/flags/index.tsx": route("/flags/", "../../../app/flags/page"),
    "app/app/lazy-actions.ts": action("later"),
    "app/app/orphan.ts": action("unused"),
    "ui/src/actions.ts": action("fromPackage"),
    "app/app/barrel.ts": `export { shared as sharedAgain } from "./actions";\nexport * from "./layout-actions";\n`,
    "app/app/button.tsx": `"use client";\nimport { sharedAgain } from "./barrel";\nexport function Button() { return null; }\n`,
    "app/app/takes-action.tsx": `"use client";\nexport function TakesAction({ action }: { action: () => void }) { return null; }\n`,
    // Every way of writing a named import: comments in each place, a trailing comma, several lines,
    // a rename, a type-only neighbour, a default next to named ones.
    "app/app/forms.tsx": `import {
  /* before */ first,
  second /* after */,
  // a line comment
  third as renamed,
  type Thing,
  fourth,
  typed,
} from "./actions";
import Default, { /* between */ fifth } from "./with-default";
export function Forms() { return null; }
`,
    "app/app/with-default.ts": `export { fifth } from "./actions";\nexport default function Default() { return null; }\n`,
    "app/app/public/page.tsx": `import { Button } from "../button";\nimport type { Thing } from "../orphan";\nexport default function Public() { return null; }\n`,
    "app/app/admin/page.tsx": `import { adminOnly } from "../actions";\nimport { TakesAction } from "../takes-action";\nconst hoisted = serverAction<typeof hoisted$action>(hoisted$fn, 0, hoisted$action);\nexport default function Admin() { return <TakesAction action={adminOnly} />; }\n`,
    "app/app/admin/layout.tsx": `import { save } from "../barrel";\nexport default function Layout() { return null; }\n`,
    "app/app/lazy/page.tsx": `export default async function Lazy() { const { later } = await import("../lazy-actions"); return null; }\n`,
    "app/app/pkg/page.tsx": `import { fromPackage } from "@acme/ui/actions";\nexport default function Pkg() { return null; }\n`,
    "app/app/forms/page.tsx": `import { Forms } from "../forms";\nexport default function FormsPage() { return null; }\n`,
    "app/src/routes/__root.tsx": `import { createRootRoute } from "@tanstack/react-router";\nexport const Route = createRootRoute({});\n`,
    "app/src/routes/public/index.tsx": route("/public/", "../../../app/public/page"),
    "app/src/routes/admin/route.tsx": route("/admin", "../../../app/admin/layout"),
    "app/src/routes/admin/index.tsx": route("/admin/", "../../../app/admin/page"),
    "app/src/routes/lazy/index.tsx": route("/lazy/", "../../../app/lazy/page"),
    "app/src/routes/pkg/index.tsx": route("/pkg/", "../../../app/pkg/page"),
    "app/src/routes/forms/index.tsx": route("/forms/", "../../../app/forms/page"),
    // The action facade's shape (a "use server" module whose implementation moved to another file): local
    // bindings exported by renaming, the export above the declarations, one action under two names, a
    // default export; the action is the $fn it wraps, whatever the binding is called.
    "app/app/facade-actions.ts": `export { b$reference as beta, a$reference as alpha, a$reference as alphaAgain };\nconst a$reference = serverAction(alpha$fn, 0, alpha$action);\nconst b$reference = serverAction(beta$fn, 0, beta$action);\nconst c$reference = serverAction(gamma$fn, 0, gamma$action);\nexport default c$reference;\n`,
    "app/app/facade/page.tsx": `import gammaAction, { alphaAgain } from "../facade-actions";\nexport default function Page() { return [alphaAgain, gammaAction]; }\n`,
    "app/src/routes/facade/index.tsx": route("/facade/", "../../../app/facade/page"),
    // A route kept outside src/routes (a routesDirectory set in tsr.config.json or the Start plugin): still a route file.
    "app/app-routes/elsewhere/index.tsx": route("/elsewhere/", "../../app/facade/page"),
    // createFileRoute under another name, and through a namespace import.
    "app/src/routes/aliased/index.tsx": `import { createFileRoute as defineRoute } from "@tanstack/react-router";\nexport const Route = defineRoute("/aliased/")({});\n`,
    "app/src/routes/spaced/index.tsx": `import * as Router from "@tanstack/react-router";\nexport const Route = Router.createFileRoute("/spaced/")({});\n`,
    // Files the router ignores (its "-" prefix): not routes, no route id to read, mapped to the routes importing them.
    "app/src/routes/helped/-data.ts": `export const loadHelped = createServerFn().handler(async () => 1);\n`,
    "app/src/routes/helped/index.tsx": `import { createFileRoute } from "@tanstack/react-router";\nimport { loadHelped } from "./-data";\nexport const Route = createFileRoute("/helped/")({ loader: () => loadHelped() });\n`,
    "app/src/routes/-unused/helper.ts": `export const nothing = 1;\n`,
    // The migration's own stand-in calls serverAction() inside a function: no warning for it; a user's file
    // in the same folder still gets one.
    "app/src/start/action-references.browser.ts": `export function dispatch(rpc) { return serverAction(rpc, 0); }\n`,
    "app/src/start/user-actions.ts": `export function make(rpc) { return serverAction(rpc, 0); }\n`,
    "app/src/start/server-function-pages-runtime.ts": `import type { ServerFunctionPages } from "./server-function-pages";\nconst PROTOCOL = "next-to-start/server-function-pages@2";\nconst PAGES: ServerFunctionPages | null = null;\nexport default function serverFunctionPagesPlugin() {}\n`,
  };
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  for (const [path, text] of Object.entries(sources)) write(path, text);
  const resolveId = async (specifier: string, importer: string) => {
    if (specifier.startsWith("@tanstack/")) return { id: join(root, "node_modules", specifier, "index.js"), external: false };
    const base = specifier === "@acme/ui/actions" ? join(root, "ui/src/actions") : resolve(dirname(importer), specifier);
    for (const ext of ["", ".ts", ".tsx"]) if (sources[`${base}${ext}`.slice(root.length + 1)] !== undefined) return { id: `${base}${ext}`, external: false };
    return null;
  };
  const context = (environment: string) => ({
    resolve: resolveId,
    environment: { name: environment },
    parse: (code: string, options: object) => parseAst(code, options as never),
    error: (message: string) => {
      throw new Error(message);
    },
  });
  const built = async (files: Record<string, string>) => {
    const warnings: string[] = [];
    const plugin = serverFunctionPages({ log: (line) => warnings.push(line) });
    (plugin.configResolved as Function)({ root: app, command: "build" });
    const transform = (plugin.transform as { handler: Function }).handler;
    // Every module once in "client" and once in "rsc", as the builds transform them.
    for (const environment of ["client", "rsc"])
      for (const [path, text] of Object.entries(files)) await transform.call(context(environment), text, join(root, path));
    const load = (plugin.load as { handler: Function }).handler;
    const runtime = join(app, "src/start/server-function-pages-runtime.ts");
    assert.equal(load.call(context("ssr"), runtime), null, "only the Nitro build fills it in");
    const text = load.call(context("nitro"), runtime) as string;
    return { pages: JSON.parse(text.match(/const PAGES: ServerFunctionPages \| null = (\{.*\})[ \t]*;?\r?$/m)![1]!), warnings };
  };
  const { pages, warnings } = await built(sources);
  // Keyed by the server function each serverAction() wraps, as Start's serverFnMeta names it.
  assert.deepEqual(pages.actions, {
    "../ui/src/actions.ts#fromPackage$fn": ["src/routes/pkg/index.tsx"],
    "app/actions.ts#adminOnly$fn": ["src/routes/admin/index.tsx"],
    "app/actions.ts#fifth$fn": ["src/routes/forms/index.tsx"],
    "app/actions.ts#first$fn": ["src/routes/forms/index.tsx"],
    "app/actions.ts#fourth$fn": ["src/routes/forms/index.tsx"],
    "app/actions.ts#second$fn": ["src/routes/forms/index.tsx"],
    "app/actions.ts#shared$fn": ["src/routes/public/index.tsx"],
    "app/actions.ts#sixth$fn": [],
    "app/actions.ts#third$fn": ["src/routes/forms/index.tsx"],
    "app/actions.ts#typed$fn": ["src/routes/forms/index.tsx"],
    "app/flags.ts#getFlags$fn": ["src/routes/flags/index.tsx"],
    "app/more-flags.ts#useFlags$fn": [],
    "app/facade-actions.ts#alpha$fn": ["app-routes/elsewhere/index.tsx", "src/routes/facade/index.tsx"],
    "app/facade-actions.ts#beta$fn": [],
    "app/facade-actions.ts#gamma$fn": ["app-routes/elsewhere/index.tsx", "src/routes/facade/index.tsx"],
    "app/admin/page.tsx#hoisted$fn": ["src/routes/admin/index.tsx"],
    "app/layout-actions.ts#save$fn": ["src/routes/admin/route.tsx"],
    "app/lazy-actions.ts#later$fn": ["src/routes/lazy/index.tsx"],
    "app/orphan.ts#unused$fn": [],
  });
  assert.deepEqual(pages.routes, {
    "src/routes/__root.tsx": "__root__", "src/routes/admin/index.tsx": "/admin/", "src/routes/admin/route.tsx": "/admin",
    "src/routes/forms/index.tsx": "/forms/", "src/routes/lazy/index.tsx": "/lazy/", "src/routes/pkg/index.tsx": "/pkg/", "src/routes/public/index.tsx": "/public/",
    "src/routes/aliased/index.tsx": "/aliased/", "src/routes/spaced/index.tsx": "/spaced/", "src/routes/helped/index.tsx": "/helped/",
    "src/routes/facade/index.tsx": "/facade/",
    "app-routes/elsewhere/index.tsx": "/elsewhere/",
    "src/routes/flags/index.tsx": "/flags/",
  });
  assert.match(warnings.join("\n"), /server action app\/orphan\.ts#unused\$fn isn't part of any page/);
  assert.deepEqual(pages.helpers, { "src/routes/-unused/helper.ts": [], "src/routes/helped/-data.ts": ["src/routes/helped/index.tsx"] });
  // The hand-over survives the app's formatter (the fixture's prettier: no semicolons; another spacing). A
  // placeholder the build can't find, or a server build that never loads the hand-over, stops the build:
  // before, the server ran without the map and refused every action (\`Server action not found\` on sign-up).
  {
    const runtime = "app/src/start/server-function-pages-runtime.ts";
    const handOver = async (text: string | null) => {
      const plugin = serverFunctionPages({ log: () => {} });
      (plugin.configResolved as Function)({ root: app, command: "build" });
      const transform = (plugin.transform as { handler: Function }).handler;
      for (const environment of ["client", "rsc"])
        for (const [path, body] of Object.entries(sources)) if (path !== runtime) await transform.call(context(environment), body, join(root, path));
      if (text !== null) {
        writeFileSync(join(root, runtime), text);
        const out = (plugin.load as { handler: Function }).handler.call(context("nitro"), join(root, runtime)) as string;
        (plugin.buildEnd as Function).call(context("nitro"));
        return out;
      }
      (plugin.buildEnd as Function).call(context("nitro"));
      return null;
    };
    for (const text of [
      `import type { ServerFunctionPages } from "./server-function-pages"\n\nconst PROTOCOL = "next-to-start/server-function-pages@2"\n\nconst PAGES: ServerFunctionPages | null = null\n\nexport default function serverFunctionPagesPlugin(): void {\n  if (PAGES) globalThis.x = PAGES\n}\n`,
      `import type { ServerFunctionPages } from './server-function-pages';\nconst PROTOCOL = 'next-to-start/server-function-pages@2';\nconst PAGES : ServerFunctionPages|null = null ;\nexport default function p() { if (PAGES) globalThis.x = PAGES }\n`,
    ]) {
      const out = (await handOver(text)) ?? "";
      assert.equal(JSON.parse(out.match(/const PAGES\s*:\s*ServerFunctionPages\s*\|\s*null\s*=\s*(\{.*\})[ \t]*;?\r?$/m)?.[1] ?? "null")?.actions?.["app/actions.ts#first$fn"]?.[0], "src/routes/forms/index.tsx", text);
    }
    const protocolLine = `const PROTOCOL = "next-to-start/server-function-pages@2";\n`;
    for (const broken of [`const PAGE = null\n`, `let PAGES = null\n`, `const PAGES = {}\n`, `const PAGES = null\nconst PAGES = null\n`])
      await assert.rejects(handOver(`${protocolLine}${broken}export default function p() {}\n`), /no longer has its one `const PAGES: ServerFunctionPages \| null = null` placeholder/, broken);
    // Its text in a comment or a string above the real line: only the declaration is filled in.
    const decoy = await handOver(`${protocolLine}// const PAGES: ServerFunctionPages | null = null;\nconst note = "const PAGES: ServerFunctionPages | null = null;";\nconst PAGES: ServerFunctionPages | null = null;\nexport default function p() {}\n`);
    assert.match(decoy ?? "", /^\/\/ const PAGES: ServerFunctionPages \| null = null;$/m);
    assert.match(decoy ?? "", /^const note = "const PAGES: ServerFunctionPages \| null = null;";$/m);
    assert.match(decoy ?? "", /^const PAGES: ServerFunctionPages \| null = \{"routes"/m);
    // A runtime file from another version of the migration (no protocol, or another one): the build stops.
    for (const protocol of ["", `const PROTOCOL = "next-to-start/server-function-pages@1";\n`])
      await assert.rejects(handOver(`${protocol}const PAGES: ServerFunctionPages | null = null;\nexport default function p() {}\n`), /isn't the runtime file this plugin hands its map to/);
    await assert.rejects(handOver(null), /didn't load src\/start\/server-function-pages-runtime\.ts/);
    // vite dev, cold: the action facade loads its implementation with import() inside the server-only
    // function, so nothing transforms the implementation (or what it imports) until the first call. The
    // plugin reads them from disk when it sees the import(), so the dev map has them before any call, as a
    // build does (an action calling another was refused on its first dev call).
    {
      const devFiles: Record<string, string> = {
        "app/app/lazy-feat.ts": action("feat"),
        "app/app/lazy-other.next-action-implementation.server.ts": `import { feat } from "./lazy-feat";\nexport async function other() { return feat(); }\n`,
        "app/app/lazy-other.ts": `const other$action = createServerOnlyFn(async (...args) => (await import("./lazy-other.next-action-implementation.server")).other(...args));\nexport const other = serverAction(other$fn, 0, other$action);\n`,
        "app/app/lazy-page/page.tsx": `import { other } from "../lazy-other";\nexport default function Page() { return other; }\n`,
        "app/src/routes/lazy-page/index.tsx": route("/lazy-page/", "../../../app/lazy-page/page"),
      };
      Object.assign(sources, devFiles);
      for (const [path, text] of Object.entries(devFiles)) write(path, text);
      const plugin = serverFunctionPages({ log: () => {} });
      (plugin.configResolved as Function)({ root: app, command: "serve" });
      const transform = (plugin.transform as { handler: Function }).handler;
      // Only what a cold dev session has loaded before the first call: the route, the page, the facade.
      for (const path of ["app/src/routes/lazy-page/index.tsx", "app/app/lazy-page/page.tsx", "app/app/lazy-other.ts"])
        await transform.call(context("rsc"), devFiles[path], join(root, path));
      // The dev map's debounced write, waited for (up to 2 s) rather than slept on.
      const expected = { other: ["src/routes/lazy-page/index.tsx"], feat: ["src/routes/lazy-page/index.tsx"] };
      let devMap: { actions: Record<string, unknown> } = { actions: {} };
      for (const started = Date.now(); Date.now() - started < 2000; await new Promise((done) => setTimeout(done, 20))) {
        try {
          devMap = JSON.parse((await import("node:fs")).readFileSync(join(app, "node_modules/.next-to-start/server-function-pages.json"), "utf8"));
        } catch {
          // Not written yet, or mid-rename.
        }
        if (isDeepStrictEqual(devMap.actions["app/lazy-other.ts#other$fn"], expected.other) && isDeepStrictEqual(devMap.actions["app/lazy-feat.ts#feat$fn"], expected.feat)) break;
      }
      assert.deepEqual(devMap.actions["app/lazy-other.ts#other$fn"], expected.other);
      assert.deepEqual(devMap.actions["app/lazy-feat.ts#feat$fn"], expected.feat, "the implementation's import, read before any call");
    }
    // src/server.ts imports the action modules the server must register: what it imports is read by parsing,
    // so an import of app/actions-old (or a comment naming app/actions) doesn't count as app/actions.
    {
      const plugin = serverFunctionPages({ log: () => {} });
      (plugin.configResolved as Function)({ root: app, command: "build" });
      await (plugin.buildStart as Function).call(context("client"));
      const transform = (plugin.transform as { handler: Function }).handler;
      const serverTs = join(app, "src/server.ts");
      const added = async (code: string) => {
        const out = (await transform.call(context("ssr"), code, serverTs)) as string | null;
        return out === null ? [] : [...out.slice(code.length).matchAll(/import "([^"]+)";/g)].map((m) => m[1]!.replace(app + "/", ""));
      };
      const all = await added("");
      assert.ok(all.includes("app/actions.ts"), all.join(", "));
      assert.ok((await added(`// app/actions\nimport "../app/actions-old";\n`)).includes("app/actions.ts"), "a near name or a comment isn't the import");
      assert.ok(!(await added(`import "../app/actions";\n`)).includes("app/actions.ts"), "imported: not added again");
    }
    // The written bundle, read back: the chunk with the hand-over must carry this build's map (its stamp).
    {
      const plugin = serverFunctionPages({ log: () => {} });
      (plugin.configResolved as Function)({ root: app, command: "build" });
      writeFileSync(join(root, runtime), sources[runtime]!);
      const out = (plugin.load as { handler: Function }).handler.call(context("nitro"), join(root, runtime)) as string;
      const stamp = JSON.parse(out.match(/const PAGES: ServerFunctionPages \| null = (\{.*\})[ \t]*;?\r?$/m)![1]!).stamp as string;
      assert.match(stamp, /^next-to-start\/server-function-pages@2#/);
      const writeBundle = (code: string, moduleIds = [join(root, runtime)]) =>
        (plugin.writeBundle as Function).call(context("nitro"), {}, { "index.mjs": { type: "chunk", fileName: "index.mjs", code, moduleIds } });
      assert.throws(() => writeBundle("function serverFunctionPagesPlugin() {}"), /index\.mjs has src\/start\/server-function-pages-runtime\.ts without this build's map/);
      assert.throws(() => writeBundle(`const PAGES = { stamp: "next-to-start/server-function-pages@2#another-build" };`), /without this build's map/);
      writeBundle("const other = 1;", [join(root, "app/app/page.tsx")]);
      assert.throws(() => (plugin.closeBundle as Function).call(context("nitro")), /no chunk it wrote contains it/);
      writeBundle(`const PAGES = ${JSON.stringify({ stamp })};`);
      (plugin.closeBundle as Function).call(context("nitro"));
    }
    // Rolldown may close twice after a load error, the second time without an
    // argument. Render failures arrive after a successful buildEnd instead.
    for (const hook of ["closeBundle", "buildEnd", "renderError"] as const) {
      const plugin = serverFunctionPages({ log: () => {} });
      (plugin.configResolved as Function)({ root: app, command: "build" });
      const nitro = context("nitro");
      const load = () => (plugin.load as { handler: Function }).handler.call(nitro, join(root, runtime));
      load();
      (plugin[hook] as Function).call(nitro, new Error("preserve this build error"));
      (plugin.closeBundle as Function).call(nitro);
      (plugin.buildStart as Function).call(nitro);
      load();
      assert.throws(() => (plugin.closeBundle as Function).call(nitro), /no chunk it wrote contains it/);
    }
    writeFileSync(join(root, runtime), sources[runtime]!);
  }
  assert.deepEqual(pages.ignore, { prefix: "-", pattern: null });
  assert.equal(pages.routes["src/routes/helped/index.tsx"], "/helped/");
  const unplacedIn = warnings.filter((w) => /isn't a module-level/.test(w)).map((w) => w.match(/in (\S+):/)?.[1]);
  assert.ok(unplacedIn.includes("src/start/user-actions.ts") && !unplacedIn.includes("src/start/action-references.browser.ts"), unplacedIn.join(", "));
  // The router's ignore prefix from its config (tsr.config.json), not a fixed "-".
  writeFileSync(join(app, "tsr.config.json"), JSON.stringify({ routeFileIgnorePrefix: "~" }));
  const tilde = await built({ ...sources, "app/src/routes/helped/~notes.ts": `export const notes = 1;\n`, "app/src/routes/helped/index.tsx": sources["app/src/routes/helped/index.tsx"]!.replace('import { loadHelped } from "./-data";\n', 'import { loadHelped } from "./-data";\nimport { notes } from "./~notes";\n') }).catch((error) => error as Error);
  assert.ok(tilde instanceof Error && /helped\/-data\.ts: its route id/.test(tilde.message), "with prefix ~, -data.ts is a route file again");
  const { rmSync } = await import("node:fs");
  rmSync(join(app, "tsr.config.json"));
  // An import that names something the action module doesn't export: the build stops instead of leaving
  // a page without its actions.
  // A name an action module exports in no form (not as a value, not as a type): a warning, once per import
  // (tsc judges the program; a misread here can only leave an action off a page, where it's refused).
  const misspelled = await built({ ...sources, "app/app/forms.tsx": `import { sevnth } from "./actions";\nexport function Forms() { return null; }\n` });
  assert.equal(misspelled.warnings.filter((w) => /forms\.tsx imports sevnth from app\/actions\.ts, which doesn't export it/.test(w)).length, 1);
  const missing = await built({ ...sources, "app/app/flags-form.tsx": `"use client";\nimport { Flagz } from "./flags";\nexport function FlagsForm() { return Flagz; }\n` });
  assert.equal(missing.warnings.filter((w) => w.includes("imports Flagz from app/flags.ts")).length, 1);
  assert.ok(!missing.warnings.some((w) => /imports (Flags|FlagShape|ambient|Local|Receipt) /.test(w)), "types are never reported");
  // A route file whose id can't be read (a createFileRoute that isn't TanStack's) stops the build too.
  await assert.rejects(built({ ...sources, "app/src/routes/odd/index.tsx": `import { createFileRoute } from "./my-routes";\nexport const Route = createFileRoute("/odd/")({});\n` }), /src\/routes\/odd\/index\.tsx: its route id .* can't be read/);
  // Actions the graph can't attribute (wrapped, assigned later, made in a loop) are named at build time.
  const shapes = await built({ ...sources, "app/app/shapes.ts": `export const wrapped = withLog(serverAction(wrapped$fn, 0, wrapped$action));\nexport let later;\nlater = serverAction(later$fn, 0, later$action);\nfor (const fn of fns) register(serverAction(fn, 0));\n` });
  assert.deepEqual(shapes.warnings.filter((w) => /isn't a module-level/.test(w) && w.includes("app/shapes.ts")).map((w) => w.match(/in (\S+: \S+)/)?.[1]), ["app/shapes.ts: wrapped$fn", "app/shapes.ts: later$fn", "app/shapes.ts: fn"]);

  // vite dev: an edit replaces what the module imported, a deletion drops it, and the map shrinks too.
  const { readFileSync } = await import("node:fs");
  const { EventEmitter } = await import("node:events");
  const dev = serverFunctionPages({ log: () => {} });
  (dev.configResolved as Function)({ root: app, command: "serve" });
  const watcher = new EventEmitter();
  (dev.configureServer as Function)({ watcher });
  const devTransform = (dev.transform as { handler: Function }).handler;
  for (const [path, text] of Object.entries(sources)) await devTransform.call(context("client"), text, join(root, path));
  // The dev map is written on a debounce (up to 250 ms after a change, longer under load): wait for the write
  // that shows the expected entry, up to 2 s, and compare what was last read.
  const devMap = async (key: string, expected: unknown) => {
    let actions: Record<string, unknown> = {};
    for (const started = Date.now(); Date.now() - started < 2000; await new Promise((done) => setTimeout(done, 20))) {
      try {
        actions = JSON.parse(readFileSync(join(app, "node_modules/.next-to-start/server-function-pages.json"), "utf8")).actions;
      } catch {
        // Not written yet, or mid-rename.
      }
      if (isDeepStrictEqual(actions[key], expected)) break;
    }
    return actions[key];
  };
  assert.deepEqual(await devMap("app/actions.ts#adminOnly$fn", ["src/routes/admin/index.tsx"]), ["src/routes/admin/index.tsx"]);
  await devTransform.call(context("client"), `export default function Admin() { return null; }\n`, join(root, "app/app/admin/page.tsx"));
  assert.deepEqual(await devMap("app/actions.ts#adminOnly$fn", []), [], "the import is gone, so is the page");
  watcher.emit("unlink", join(root, "app/app/lazy/page.tsx"));
  assert.deepEqual(await devMap("app/lazy-actions.ts#later$fn", []), []);

  // In vite dev, Start's import protection throws when another plugin's transform resolves through it:
  // the graph skips that import, and the module still transforms.
  const throwing = { ...context("client"), resolve: () => Promise.reject(new Error('The "code" property of ModuleInfo is not supported.')) };
  assert.equal(await devTransform.call(throwing, sources["app/app/public/page.tsx"], join(root, "app/app/public/page.tsx")), null);
});

test("a required external stays a require() that runs when the code does, and nothing runs it at build time", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { lazyRequireExternals } = await import("../stand-ins/server-externals.ts");
  // the fixture: ssh2 requires cpu-features inside try/catch; Nitro hoists that require to a static import,
  // so an unbuilt addon failed every page. The reviewer's second case: a package that needs an env var at load.
  const app = mkdtempSync(join(tmpdir(), "server-externals-"));
  const dep = (name: string, main: string) => {
    mkdirSync(join(app, "node_modules", name), { recursive: true });
    writeFileSync(join(app, "node_modules", name, "package.json"), JSON.stringify({ name, main: "index.js" }));
    writeFileSync(join(app, "node_modules", name, "index.js"), main);
  };
  dep("cpu-features", `globalThis.__ranCpuFeatures = true; module.exports = require("./build/Release/cpufeatures.node");`);
  dep("needs-env", `globalThis.__ranNeedsEnv = true; if (!process.env.NEEDS_ENV) throw new Error("NEEDS_ENV is not set");`);
  const importer = join(app, "node_modules", "ssh2", "constants.js");
  const [plugin] = lazyRequireExternals(() => {});
  const handler = (plugin!.resolveId as { handler: Function }).handler;
  // Nitro answers a required external with its facade, which imports it at the top of the chunk.
  const nitro = { resolve: async (id: string) => ({ id: `\0nitro-require-external:${id}`, external: false }) };
  const resolve = (id: string, kind = "require-call", context: object = nitro) => handler.call(context, id, importer, { kind });
  assert.deepEqual(await resolve("cpu-features"), { id: "cpu-features", external: true });
  assert.deepEqual(await resolve("needs-env"), { id: "needs-env", external: true });
  // An external Vite resolves itself is kept a require() the same way; imports and bundled modules are left alone.
  assert.deepEqual(await resolve("pg", "require-call", { resolve: async () => ({ id: "pg", external: true }) }), { id: "pg", external: true });
  assert.equal(await resolve("cpu-features", "import-statement"), null);
  assert.equal(await resolve("bundled", "require-call", { resolve: async () => ({ id: join(app, "node_modules", "bundled", "index.js"), external: false }) }), null);
  assert.equal(await resolve("node:fs"), null);
  const ran = globalThis as { __ranCpuFeatures?: boolean; __ranNeedsEnv?: boolean };
  assert.equal(ran.__ranCpuFeatures, undefined);
  assert.equal(ran.__ranNeedsEnv, undefined);
});

test("shipped externals keep the name the caller requires and the version it resolves, or the build fails", async () => {
  // An npm alias was copied under the package's own name (MODULE_NOT_FOUND from
  // .output), and where the importer resolved v2 the output kept Nitro's v1 after only a warning.
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { createRequire } = await import("node:module");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { shipRequiredExternals } = await import("../stand-ins/server-externals.ts");
  const root = mkdtempSync(join(tmpdir(), "ship-externals-"));
  const pkg = (dir: string, manifest: object, main: string) => {
    mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, dir, "package.json"), JSON.stringify({ main: "index.js", ...manifest }));
    writeFileSync(join(root, dir, "index.js"), main);
  };
  // "my-alias": "npm:real-pkg@1", which needs dep-y@2 while the app (and Nitro's output) has dep-y@1.
  pkg("app/node_modules/my-alias", { name: "real-pkg", version: "1.0.0", dependencies: { "dep-y": "2" } }, `module.exports = "real+" + require("dep-y");`);
  pkg("app/node_modules/my-alias/node_modules/dep-y", { name: "dep-y", version: "2.0.0" }, `module.exports = "dep-y@2";`);
  pkg("app/node_modules/dep-y", { name: "dep-y", version: "1.0.0" }, `module.exports = "dep-y@1";`);
  pkg("app/node_modules/gate", { name: "gate", version: "1.0.0" }, ``);
  pkg("app/node_modules/gate/node_modules/conflict", { name: "conflict", version: "2.0.0" }, `module.exports = 2;`);
  const importer = join(root, "app/node_modules/gate/index.js");
  const server = join(root, "out/server");
  pkg("out/server/node_modules/dep-y", { name: "dep-y", version: "1.0.0" }, `module.exports = "dep-y@1";`);
  pkg("out/server/node_modules/conflict", { name: "conflict", version: "1.0.0" }, `module.exports = 1;`);
  const logged: string[] = [];
  shipRequiredExternals([{ id: "my-alias", importer }], server, (line) => logged.push(line));
  // A chunk in .output requires it by the alias, and gets the alias's own dep-y@2.
  const fromChunk = createRequire(join(server, "_ssr", "chunk.mjs"));
  assert.equal(fromChunk("my-alias"), "real+dep-y@2");
  assert.equal(fromChunk("dep-y"), "dep-y@1", "the top-level dep-y others use is left alone");
  assert.match(logged.join("\n"), /shipped my-alias \(real-pkg\)@1\.0\.0/);
  // The importer resolves conflict@2, but the output's node_modules/conflict is 1: the build fails.
  assert.throws(() => shipRequiredExternals([{ id: "conflict", importer }], server, () => {}), /requires conflict \(conflict@2\.0\.0 here\), but \.output\/server\/node_modules\/conflict is already conflict@1\.0\.0/);
});

test("Nitro ships only literal Node createRequire calls to installed optional native packages", async () => {
  const { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { parseSync } = await import("vite");
  const { lazyRequireExternals } = await import("../stand-ins/server-externals.ts");
  const root = mkdtempSync(join(tmpdir(), "native-optional-"));
  const ship = (dir: string, manifest: object, file: string) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify(manifest));
    writeFileSync(join(dir, file), "");
  };
  try {
    const mods = join(root, "node_modules", ".pnpm", "wrapper", "node_modules");
    ship(join(mods, "wrapper"), { name: "wrapper", optionalDependencies: { installed: "*", absent: "*", unrelated: "*", plain: "*", shadow: "*" } }, "index.mjs");
    for (const name of ["installed", "unrelated", "plain", "shadow"]) {
      const main = name === "plain" ? "index.cjs" : "binding.node";
      ship(join(mods, name), { name, main }, main);
    }
    const importer = join(mods, "wrapper", "index.mjs");
    const output = join(root, "deploy");
    const [, write, native] = lazyRequireExternals(() => {});
    assert.equal(typeof native!.transform, "function");
    const transform = native!.transform as (this: { parse: Function }, code: string, id: string) => unknown;
    const ctx = { parse: (text: string) => parseSync("index.mjs", text).program };
    transform.call(ctx, `import { createRequire as create } from "module";
const use = create(import.meta.url);
use("installed"); use("absent"); use("plain");
const dynamic = "unrelated"; use(dynamic); use("./binding.node");
const renamed = create(import.meta.url);
function collision({ renamed }) { renamed("shadow"); }
renamed("shadow");`, importer);
    const hook = write!.writeBundle as { handler(output: { dir: string }): void };
    hook.handler({ dir: output });
    assert.equal(existsSync(join(output, "node_modules", "installed", "binding.node")), true);
    for (const name of ["unrelated", "plain", "absent", "shadow"]) assert.equal(existsSync(join(output, "node_modules", name)), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("in vite dev's dependency optimizer, only a package's optionalDependencies are left unbundled, and it says so", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { optionalRequiresInDeps } = await import("../stand-ins/server-externals.ts");
  const app = mkdtempSync(join(tmpdir(), "optional-deps-"));
  mkdirSync(join(app, "node_modules", "ssh2", "lib"), { recursive: true });
  writeFileSync(join(app, "node_modules", "ssh2", "package.json"), JSON.stringify({ name: "ssh2", optionalDependencies: { "cpu-features": "~0.0.10" } }));
  const importer = join(app, "node_modules", "ssh2", "lib", "constants.js");
  const logged: string[] = [];
  const plugin = optionalRequiresInDeps((line) => logged.push(line));
  assert.deepEqual(await plugin.resolveId("cpu-features", importer, { kind: "require-call" }), { id: "cpu-features", external: true });
  assert.match(logged.join("\n"), /cpu-features.*optional dependency of ssh2/);
  // Anything else is the optimizer's: an unguarded missing require still fails it, as Next.js dev reports it.
  assert.equal(await plugin.resolveId("./fixture-absolutely-missing.cjs", importer, { kind: "require-call" }), null);
  assert.equal(await plugin.resolveId("ssh2-streams", importer, { kind: "require-call" }), null);
  assert.equal(await plugin.resolveId("cpu-features", importer, { kind: "import-statement" }), null);
  assert.equal(await plugin.resolveId("cpu-features", join(app, "src", "app.ts"), { kind: "require-call" }), null);
  assert.equal(logged.length, 1);
});

test("next/image's getImageProps gives the <img> attributes <Image> renders, with no srcSet since there's no optimizer", async () => {
  // the fixture's apps/website builds <picture> sources from getImageProps().props.
  const { getImageProps } = await import("../stand-ins/next/image-props.ts");
  const { props } = getImageProps({ src: "/light.png", alt: "Feature", width: 900, height: 780, sizes: "50vw", quality: 80, loading: "lazy", className: "rounded", decoding: "async" });
  // No fetchPriority key when it isn't "high" (Next.js sets it to undefined; React renders both the same).
  assert.deepEqual(props, { decoding: "async", alt: "Feature", sizes: "50vw", className: "rounded", src: "/light.png", width: 900, height: 780, loading: "lazy", style: {} });
  assert.equal(props.srcSet, undefined);
  assert.deepEqual(getImageProps({ src: { src: "/a.png", width: 10, height: 20 }, alt: "", priority: true }).props, { decoding: "async", fetchPriority: "high", alt: "", src: "/a.png", width: 10, height: 20, loading: "eager", style: {} });
});

const exitPlugin = new URL("../stand-ins/exit-on-signal.ts", import.meta.url).pathname;

/**
 * Nitro's Node server as it runs in .output: srvx closes the HTTP server on the signal (in-flight
 * requests finish first), then Nitro calls the `close` hooks; plus what kept the fixture's server alive,
 * a client retrying a connection on a timer. `/slow` answers after 850 ms and leaves 400 ms of after() work.
 */
const NITRO_LIKE_SERVER = (timeoutSeconds: number, closeHooks = true) => `
  import { createServer } from "node:http";
  import { exitOnSignal, pendingAfterWork } from ${JSON.stringify(exitPlugin)};
  const fns = [];
  exitOnSignal({ hooks: { hook: (name, fn) => fns.push(fn) } }, { timeoutSeconds: ${timeoutSeconds} });
  const server = createServer((req, res) => {
    if (req.url !== "/slow") return res.end("ok");
    setTimeout(() => {
      res.end("slow ok");
      const work = new Promise((resolve) => setTimeout(() => { console.log("after done"); resolve(); }, 400));
      pendingAfterWork().add(work);
      work.finally(() => pendingAfterWork().delete(work));
    }, 850);
  }).listen(0, "127.0.0.1", () => console.log("port " + server.address().port));
  ${closeHooks ? `for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => server.close(async () => { for (const fn of fns) await fn(); }));` : ""}
  setInterval(() => {}, 200);
`;

async function startServer(code: string) {
  const { spawn } = await import("node:child_process");
  const child = spawn(process.execPath, ["--input-type=module", "-e", code], { stdio: ["ignore", "pipe", "inherit"] });
  let out = "";
  child.stdout!.on("data", (chunk) => (out += chunk));
  const exited = new Promise<number | null>((resolve) => child.once("exit", (c) => resolve(c)));
  let gone = false;
  void exited.then(() => (gone = true));
  const port = await new Promise<number>((resolve, reject) => {
    const check = () => {
      const m = /port (\d+)/.exec(out);
      if (m) resolve(Number(m[1]));
      else if (gone) reject(new Error(`the server exited before listening: ${out}`));
      else setTimeout(check, 20);
    };
    check();
  });
  return { child, port, exited, output: () => out };
}

test("on SIGTERM the server finishes the request in flight and its after() work, then exits 143, though a reconnect loop keeps running", async () => {
  const server = await startServer(NITRO_LIKE_SERVER(5));
  // A request that doesn't keep its connection open after the answer, as srvx's force-close would end it anyway.
  const { request } = await import("node:http");
  const response = new Promise<[number, string]>((resolve, reject) => {
    request({ host: "127.0.0.1", port: server.port, path: "/slow", agent: false }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve([res.statusCode ?? 0, body]));
    }).on("error", reject).end();
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  const started = Date.now();
  server.child.kill("SIGTERM");
  assert.deepEqual(await response, [200, "slow ok"]);
  assert.equal(await server.exited, 143);
  assert.match(server.output(), /after done/);
  const ms = Date.now() - started;
  assert.ok(ms >= 1100 && ms < 3000, `exited after ${ms}ms`);
});

test("on SIGINT it exits 130 once the server has closed", async () => {
  const server = await startServer(NITRO_LIKE_SERVER(5));
  server.child.kill("SIGINT");
  assert.equal(await server.exited, 130);
});

test("when nothing closes the server (srvx's handler is off under CI), it exits SERVER_SHUTDOWN_TIMEOUT + 2 s after the signal", async () => {
  const server = await startServer(NITRO_LIKE_SERVER(0, false));
  const started = Date.now();
  server.child.kill("SIGTERM");
  assert.equal(await server.exited, 143);
  const ms = Date.now() - started;
  assert.ok(ms >= 1800 && ms < 4000, `exited after ${ms}ms`);
});

test("next/server's after() work is in the set the shutdown waits on until it finishes", async () => {
  const { after } = await import("../stand-ins/next/server.ts");
  const { pendingAfterWork } = await import("../stand-ins/exit-on-signal.ts");
  let finish!: () => void;
  after(new Promise<void>((resolve) => (finish = resolve)));
  assert.equal(pendingAfterWork().size, 1);
  finish();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(pendingAfterWork().size, 0);
});

// next.config's experimental.serverActions.allowedOrigins: our port of Next.js's matcher against the one the
// installed Next.js (16.2.0) runs, on every pattern and host below. Any difference fails.
test("allowedOrigins hosts match exactly as the installed Next.js matches them", async () => {
  const { createRequire } = await import("node:module");
  const next = createRequire(import.meta.url)("next/dist/server/app-render/csrf-protection.js") as {
    isCsrfOriginAllowed(originDomain: string, allowedOrigins?: string[]): boolean;
  };
  const ours = await import("../stand-ins/next/allowed-origins.ts");
  const patterns = [
    "example.com", "*.example.com", "**.example.com", "*", "**", "*.*", "**.*", "*.com", "a.*.example.com",
    "example.*", "example.com.*", "example.**", "*.example.**", "localhost:3000", "*.localhost:3000", "Example.COM",
    "*.EXAMPLE.com", "example.com.", "", ".", "..", "https://example.com", "http://example.com:80",
    "xn--bcher-kva.example", "bücher.example", "*.xn--bcher-kva.example", "**.com", "*.*.example.com",
    "a_b.example.com", "a*b.example.com", "*.example.com.", "example.com:00080", "127.1", "999.999.999.999",
  ];
  const hosts = [
    "example.com", "sub.example.com", "a.b.example.com", "EXAMPLE.com", "Sub.Example.Com", "example.com.", "example.org",
    "evil.com", "com", "localhost:3000", "localhost:3001", "a.localhost:3000", "", "null", "xn--bcher-kva.example",
    "bücher.example", "sub.xn--bcher-kva.example", "example.com:443", "a.example.com.evil.com", "example.com.evil.com",
    "a_b.example.com", "a*b.example.com", "x.example.com.", "example.com:00080", "127.1", "999.999.999.999",
  ];
  const differences: string[] = [];
  for (const host of hosts)
    for (const pattern of patterns) {
      const theirs = next.isCsrfOriginAllowed(host, [pattern]);
      const mine = ours.isCsrfOriginAllowed(host, [pattern]);
      if (theirs !== mine) differences.push(`${JSON.stringify(host)} vs ${JSON.stringify(pattern)}: Next ${theirs}, ours ${mine}`);
    }
  assert.deepEqual(differences, []);
  // The app's list accepts every pattern Next.js matches anything for, unchanged (only a pasted URL fails).
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const pattern of patterns)
      if (hosts.some((host) => next.isCsrfOriginAllowed(host, [pattern])))
        assert.deepEqual(ours.checkedOrigins([pattern]), [pattern], `accepted as written: ${pattern}`);
  } finally {
    console.warn = warn;
  }
  // A lone wildcard never allows anything, as in Next.js.
  for (const host of hosts) assert.equal(ours.isCsrfOriginAllowed(host, ["*", "**"]), false, host);
  // The Origin header becomes the host Next.js checks (action-handler.js): "null" stays "null"; garbage refuses.
  assert.equal(ours.isAllowedOrigin("https://Sub.Example.com", ["*.example.com"]), true);
  assert.equal(ours.isAllowedOrigin("http://localhost:3001", ["localhost:3001"]), true);
  assert.equal(ours.isAllowedOrigin("http://localhost:3000", ["localhost:3001"]), false);
  assert.equal(ours.isAllowedOrigin("null", ["*.example.com"]), false);
  assert.equal(ours.isAllowedOrigin("not a url", ["*.example.com"]), false);
  assert.equal(ours.isAllowedOrigin(null, ["*.example.com"]), false);
  assert.equal(ours.isAllowedOrigin("https://example.com", []), false);
});

// The path the router matches is the one the proxy and next.config's rules match: an escaped letter, digit or
// -._~ goes to its plain spelling first; what the router would read loosely is refused.
test("requestPath gives the router's path, the plain spelling to go to, or a refusal", async () => {
  const { requestPath, localPage } = await import("../stand-ins/next/request.ts");
  assert.deepEqual(requestPath("/admin"), { path: "/admin" });
  assert.deepEqual(requestPath("/ADMIN"), { path: "/ADMIN" }, "another path: routes match case-sensitively");
  assert.deepEqual(requestPath("/%61dmin/%7Ex"), { redirect: "/admin/~x" });
  assert.deepEqual(requestPath("/%2561dmin"), { path: "/%2561dmin" });
  assert.deepEqual(requestPath("/blog/%C3%A9t%C3%A9"), { path: "/blog/été" });
  assert.deepEqual(requestPath("/blog/a%2Fb"), { path: "/blog/a%2Fb" }, "an escaped / stays escaped, as the router keeps it");
  assert.deepEqual(requestPath("/blog/hello%20world"), { path: "/blog/hello world" });
  assert.deepEqual(requestPath("/admin/%09"), { path: "/admin/%09" }, "the router escapes control characters again");
  for (const refused of ["/admin%20", "/%20admin", "/admin%", "/admin%zz", "/admin\\x"]) assert.equal(requestPath(refused), null, refused);
  // A page hint in another spelling isn't taken: the function's own route URL is checked instead.
  assert.equal(localPage("/%61dmin", "http://x.test"), null);
  assert.equal(localPage("/admin%20", "http://x.test"), null);
  assert.equal(localPage("/admin", "http://x.test")?.pathname, "/admin");
});

// The app's list of other origins can't change once the server has it: frozen where it's defined, checked there
// (an entry that could never match fails the start, named), and the CSRF check holds its own frozen copy.
test("the allow-list is checked and frozen where it's defined, and the CSRF check keeps its own frozen copy", async () => {
  "use strict";
  const { allowedOrigins } = await import("../stand-ins/allowed-origins.ts");
  const { checkedOrigins, isAllowedOrigin } = await import("../stand-ins/next/allowed-origins.ts");
  assert.deepEqual(allowedOrigins, []);
  assert.ok(Object.isFrozen(allowedOrigins));
  const list = checkedOrigins(["app.example.com", "*.example.com", "**.example.org", "localhost:3000", "Mixed.Example", "*.example.com:8443", "127.0.0.1:3000", "[::1]:3000", "[2001:db8::1]", "xn--bcher-kva.example", "a-b.example", "*.*.example.com", "example.com.", "a_b.example.com", "a*b.example.com"]);
  assert.ok(Object.isFrozen(list));
  // Each accepted form matches a host a browser's Origin gives, as Next.js's matcher reads it.
  for (const [entry, origin] of [
    ["*.example.com:8443", "https://a.example.com:8443"],
    ["127.0.0.1:3000", "http://127.0.0.1:3000"],
    ["[::1]:3000", "http://[::1]:3000"],
    ["[2001:db8::1]", "https://[2001:db8::1]"],
    ["xn--bcher-kva.example", "https://bücher.example"],
    ["*.*.example.com", "https://a.b.example.com"],
    ["**.example.org", "https://a.b.c.example.org"],
  ] as const)
    assert.equal(isAllowedOrigin(origin, checkedOrigins([entry])), true, `${entry} matches ${origin}`);
  assert.throws(() => (list as string[]).push("evil.example"), TypeError);
  assert.throws(() => ((list as string[])[0] = "evil.example"), TypeError);
  assert.equal(isAllowedOrigin("https://evil.example", list), false, "decisions unchanged");
  assert.equal(isAllowedOrigin("https://app.example.com", list), true);
  const source = ["app.example.com"];
  const copy = checkedOrigins(source);
  source.push("evil.example");
  assert.deepEqual(copy, ["app.example.com"], "a copy: the array it was given can't reach it later");
  // A pasted URL, not a host pattern: the build fails, naming the entry.
  for (const [entry, why] of [
    [42, /entry 1 \(42\) isn't a string/],
    ["app .example.com", /whitespace/],
    ["https://app.example.com", /has a scheme/],
    ["app.example.com/path", /has a path/],
    ["user@app.example.com", /credentials/],
    ["app.example.com?x=1", /query or fragment/],
    ["app.example.com#top", /query or fragment/],
    ["app.example.com:0", /port that isn't a number from 1 to 65535/],
    ["app.example.com:65536", /port that isn't a number/],
    ["app.example.com:80a", /port that isn't a number/],
    ["app.example.com:", /port that isn't a number/],
    ["[::1]:x", /port that isn't a number/],
  ] as const)
    assert.throws(() => checkedOrigins([entry]), why, String(entry));
  // Inert entries (no browser Origin can equal them) are kept as written, with a warning that names them.
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (message: string) => void warnings.push(message);
  try {
    for (const [entry, why] of [
      ["example.com:00080", /zero-padded port; did you mean example\.com:80\?/],
      ["127.1", /would spell it 127\.0\.0\.1; did you mean 127\.0\.0\.1\?/],
      ["999.999.999.999", /isn't a host a browser can have/],
      ["[0:0:0:0:0:0:0:1]:3000", /would spell it \[::1\]; did you mean \[::1\]:3000\?/],
      ["bücher.example", /would spell it xn--bcher-kva\.example/],
      ["*", /lone wildcard/],
      ["", /is empty/],
    ] as const) {
      warnings.length = 0;
      assert.deepEqual(checkedOrigins([entry]), [entry], `kept: ${entry}`);
      assert.match(warnings.join("\n"), why, entry);
    }
    // What Next.js matches as written: no warning.
    for (const entry of ["example.com.", "a_b.example.com", "a*b.example.com", "Mixed.Example", "xn--bcher-kva.example", "[::1]:3000", "**.example.org"]) {
      warnings.length = 0;
      assert.deepEqual(checkedOrigins([entry]), [entry]);
      assert.deepEqual(warnings, [], entry);
    }
  } finally {
    console.warn = warn;
  }
  // The entry copies the list once, frozen, and its check reads only the copy.
  const entry = readFileSync(new URL("../stand-ins/next-page-request.ts", import.meta.url), "utf8");
  assert.match(entry, /^const listedOrigins: readonly string\[\] = Object\.freeze\(\[\.\.\.allowedOrigins\]\);$/m);
  const code = entry.split("\n").filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join("\n");
  assert.equal(code.match(/\ballowedOrigins\b/g)?.length, 2, "imported, then copied: used nowhere else");
});

test("an asset index's extensionless public target keeps its own path under trailingSlash", async () => {
  const state = globalThis as { __nextToStartPublicAssets?: unknown };
  const previous = state.__nextToStartPublicAssets;
  const { bindPublicAssets } = await import("../stand-ins/next/request.ts");
  bindPublicAssets({
    has: pathname => pathname === "/license",
    needsProxy: () => false,
    canonicalPathOf: pathname => pathname === "/notice" ? "/license" : undefined,
    serve: async () => new Response("Terms"),
  });
  try {
    const handle = () => new Response("page");
    const pipeline = { config: { trailingSlash: true } };
    const first = await runNextPipeline(new Request("http://app.test/notice"), pipeline, handle);
    assert.equal(first.headers.get("location"), "/license");
    const file = await runNextPipeline(new Request("http://app.test/license"), pipeline, handle);
    assert.equal(await file.text(), "Terms");
    // Development also indexes directories with an index.html. Under
    // the default slash policy, remove a trailing slash before proxy.
    bindPublicAssets({
      has: path => path === "/manual/" || path === "/manual",
      needsProxy: () => true,
      serve: async () => new Response("Manual"),
    });
    const guarded = { config: {}, proxy: () => NextResponse.redirect("http://app.test/login") };
    const slash = await runNextPipeline(new Request("http://app.test/manual/?v=1"), guarded, handle);
    assert.deepEqual([slash.status, slash.headers.get("location")], [308, "/manual?v=1"]);
    const next = await runNextPipeline(new Request("http://app.test/manual?v=1"), guarded, handle);
    assert.deepEqual([next.status, next.headers.get("location")], [307, "/login"]);
  } finally {
    state.__nextToStartPublicAssets = previous;
  }
});

test("canonicalPathOf: a public file's own path for any other spelling of it, undefined otherwise", async () => {
  const { canonicalPathOf } = await import("../stand-ins/static-proxy-path.ts");
  for (const base of ["", "/mount"]) {
    // The index keys files with the base, as Nitro's does; one covered by proxy.ts, one not, one with a space
    // and one with a non-ASCII name.
    const files = new Set(["/admin/report.txt", "/gate/secret.txt", "/open/secret.txt", "/a b.txt", "/café.txt"].map((file) => base + file));
    const isFile = (identity: string) => files.has(identity);
    const rows: [string, string | undefined][] = [
      // An escaped letter, upper or lower hex.
      ["/%67ate/secret.txt", "/gate/secret.txt"],
      ["/g%61te/secret.txt", "/gate/secret.txt"],
      ["/%6Fpen/secret.txt", "/open/secret.txt"],
      ["/%6fpen/secret.txt", "/open/secret.txt"],
      // Doubled slashes, dot segments as a raw path carries them.
      ["//gate/secret.txt", "/gate/secret.txt"],
      ["/gate//secret.txt", "/gate/secret.txt"],
      ["/admin//report.txt", "/admin/report.txt"],
      ["/admin/./report.txt", "/admin/report.txt"],
      // Escapes in their own spelling are uppercase hex, as URL writes them.
      ["/caf%c3%a9.txt", "/caf%C3%A9.txt"],
      ["/a%20b.txt", undefined],
      ["/caf%C3%A9.txt", undefined],
      // Canonical already: undefined (a trailing slash is the trailingSlash policy's, not the file's).
      ["/gate/secret.txt", undefined],
      ["/admin/report.txt/", undefined],
      // No such file (by any spelling), or a different file by case: undefined.
      ["/%67ate/missing.txt", undefined],
      ["/GATE/secret.txt", undefined],
      ["//evil.example/x", undefined],
    ];
    for (const [path, own] of rows)
      assert.equal(canonicalPathOf(base + path, isFile), own === undefined ? undefined : base + own, `${base}${path}`);
    // Every public file, covered by proxy.ts or not: the method doesn't know about the proxy.
    assert.equal(canonicalPathOf(`${base}//open/secret.txt`, isFile), `${base}/open/secret.txt`);
  }
  // The base itself spelled another way is part of the path the file is named by.
  assert.equal(canonicalPathOf("/%6Dount/gate/secret.txt", (identity) => identity === "/mount/gate/secret.txt"), "/mount/gate/secret.txt");
  assert.equal(canonicalPathOf("relative/x", () => true), undefined);
});

// A form's submission reaches the action as a FormData, Files and all, with the call's other arguments in order.
test("a call whose arguments include a FormData goes as that FormData, and comes back as the same argument list", async () => {
  const { ACTION_ARGS_FIELD, decodeActionArgs, encodeActionArgs } = await import("../stand-ins/action-args.ts");
  const form = new FormData();
  form.append("m", "x");
  form.append("m", "y");
  form.append("f", new File(["hello"], "note.txt", { type: "text/plain" }));
  const state = { count: 1, when: new Date(0), tags: new Set(["a"]), map: new Map([["k", 1n]]), gone: undefined, nan: Number.NaN, inf: -Infinity, zero: -0, $nextToStart: "an app's own key" };
  // useActionState's (previous state, FormData); a .bind() value before it.
  const sent = encodeActionArgs(["bound", state, form]);
  assert.ok(sent instanceof FormData, "sent as a FormData");
  const [bound, decodedState, decodedForm] = decodeActionArgs(sent);
  assert.equal(bound, "bound");
  assert.ok(decodedForm instanceof FormData);
  assert.deepEqual((decodedForm as FormData).getAll("m"), ["x", "y"], "every value of one name, in order");
  const file = (decodedForm as FormData).get("f");
  assert.ok(file instanceof File && file.name === "note.txt" && (await file.text()) === "hello", "a File stays a File");
  assert.equal((decodedForm as FormData).get(ACTION_ARGS_FIELD), null, "the reserved field isn't the action's");
  const s = decodedState as typeof state;
  assert.equal(s.count, 1);
  assert.ok(s.when instanceof Date && s.when.getTime() === 0);
  assert.deepEqual([...s.tags], ["a"]);
  assert.ok(s.map instanceof Map && s.map.get("k") === 1n);
  assert.ok("gone" in s && s.gone === undefined, "undefined survives");
  assert.ok(Number.isNaN(s.nan) && s.inf === -Infinity && Object.is(s.zero, -0));
  assert.equal(s.$nextToStart, "an app's own key", "an object with the tag key itself is escaped");
  // No FormData: the arguments as they are (Start serializes them). A FormData posted alone: the one argument.
  assert.deepEqual(encodeActionArgs([1, "a"]), [1, "a"]);
  const plain = new FormData();
  plain.set("a", "1");
  const [only] = decodeActionArgs(plain);
  assert.ok(only instanceof FormData && only.get("a") === "1");
  // What can't go, as under Next.js; and what a client can't make the server build.
  assert.throws(() => encodeActionArgs([() => 1, form]), /A function can't be passed to a server action/);
  const crafted = new FormData();
  crafted.set(ACTION_ARGS_FIELD, JSON.stringify({ at: 0, args: [null, { ["__proto__"]: { polluted: true } }] }));
  const [, object] = decodeActionArgs(crafted);
  assert.equal(({} as { polluted?: boolean }).polluted, undefined, "no prototype reached");
  assert.equal(Object.getPrototypeOf(object), Object.prototype);
  for (const bad of [{ at: 5, args: [null] }, { at: -1, args: [null] }, { at: 0, args: "x" }, { at: 0, args: [null, { $nextToStart: "nope" }] }]) {
    const raw = new FormData();
    raw.set(ACTION_ARGS_FIELD, JSON.stringify(bad));
    assert.throws(() => decodeActionArgs(raw), /Invalid server action arguments/, JSON.stringify(bad));
  }
});

// next.config's runtime options are evaluated once, as the app builds, and the server gets plain data.
test("next.config's headers(), redirects() and rewrites() are baked as plain data, and a failing one is named", async () => {
  const { bakeNextConfig, bakedModule } = await import("../stand-ins/next-config-at-build.ts");
  let calls = 0;
  const data = await bakeNextConfig({
    basePath: "/docs",
    trailingSlash: true,
    async headers() {
      calls += 1;
      return [{ source: "/:path*", headers: [{ key: "x-calls", value: String(calls) }] }];
    },
    redirects: () => [{ source: "/old", destination: "/", permanent: true }],
    rewrites: async () => ({ beforeFiles: [{ source: "/a", destination: "/b" }] }),
    // Build-only options aren't the server's.
    reactStrictMode: true,
  });
  assert.equal(calls, 1);
  assert.deepEqual(data, {
    basePath: "/docs",
    trailingSlash: true,
    headers: [{ source: "/:path*", headers: [{ key: "x-calls", value: "1" }] }],
    redirects: [{ source: "/old", destination: "/", permanent: true }],
    rewrites: { beforeFiles: [{ source: "/a", destination: "/b" }] },
  });
  // The module the server imports: the data, and the three functions returning it.
  const source = bakedModule(data);
  const module = await import(`data:text/javascript,${encodeURIComponent(source)}`);
  assert.equal(module.default.basePath, "/docs");
  assert.deepEqual(await module.default.headers(), data["headers"]);
  assert.deepEqual(await module.default.rewrites(), data["rewrites"]);
  assert.deepEqual(module.headerRules, data["headers"]);
  assert.deepEqual((await import(`data:text/javascript,${encodeURIComponent(bakedModule({}))}`)).headerRules, []);
  assert.doesNotMatch(source, /calls \+= 1/, "no config code");
  // A function that throws fails the build, named, with Node's error kept as the cause.
  const failure = new Error("require() cannot be used on an ESM graph with top-level await");
  await assert.rejects(bakeNextConfig({ headers: () => { throw failure; } }), (error: Error) =>
    /^next\.config's headers\(\) failed when the app builds: require\(\) cannot be used on an ESM graph/.test(error.message) && error.cause === failure);
  // A property that isn't a function is no such function, as Next.js reads it (typeof config.x !== "function").
  assert.deepEqual(await bakeNextConfig({ redirects: "nope" as never, headers: 0 as never, rewrites: null as never }), {});
});

// As Next.js calls them: on the config (`this`), and their rules checked before they're kept, named by function,
// index and field. Plain data out, whatever the rule objects were.
test("next.config's functions are called on the config, and their rules are checked as Next.js checks them", async () => {
  const { bakeNextConfig, bakeWarnings, clientImportError, nextConfigAtBuild } = await import("../stand-ins/next-config-at-build.ts");
  const bound = await bakeNextConfig({
    reactStrictMode: true,
    async headers(this: { reactStrictMode?: boolean }) {
      return [{ source: "/", headers: [{ key: "x-strict", value: String(this.reactStrictMode) }] }];
    },
  } as never);
  assert.deepEqual(bound["headers"], [{ source: "/", headers: [{ key: "x-strict", value: "true" }] }]);
  // A class instance with the right fields is a rule (Next.js reads its fields); an undefined field is left out.
  class Rule { source = "/a"; destination = "/b"; basePath = undefined; }
  assert.deepEqual((await bakeNextConfig({ rewrites: () => [new Rule()] } as never))["rewrites"], [{ source: "/a", destination: "/b" }]);
  // A statusCode wins over permanent, as in Next.js; both may be set.
  assert.deepEqual((await bakeNextConfig({ redirects: () => [{ source: "/a", destination: "/b", statusCode: 301, permanent: true }] } as never))["redirects"], [{ source: "/a", destination: "/b", statusCode: 301, permanent: true }]);
  const rejects = async (config: object, message: RegExp) => assert.rejects(bakeNextConfig(config as never), message, String(message));
  await rejects({ headers: () => [{ source: "/", headers: [{ key: "x", value: 1n }] }] }, /^Error: next\.config's headers\(\) rule 0: `headers\[0\]`\.value must be a string \(got a bigint\)$/);
  await rejects({ headers: () => [{ source: "/", headers: [{ key: "x", value: new Date(0) }] }] }, /headers\(\) rule 0: `headers\[0\]`\.value must be a string \(got a Date\)/);
  await rejects({ headers: () => [{ source: "/", headers: [] }] }, /headers\(\) rule 0: `headers` can't be empty/);
  await rejects({ redirects: () => [{ source: "/a", destination: "/b", permanent: true }, { source: /x/, destination: "/b", permanent: true }] }, /redirects\(\) rule 1: `source` must be a string starting with \/ \(got a RegExp\)/);
  await rejects({ redirects: () => [{ source: "/a", destination: "/b" }] }, /redirects\(\) rule 0: `permanent` is missing/);
  await rejects({ redirects: () => [{ source: "/a", destination: "/b", statusCode: 200 }] }, /redirects\(\) rule 0: `statusCode` must be one of 301, 302, 303, 307, 308/);
  await rejects({ redirects: () => [{ source: "/a", destination: () => "/b", permanent: false }] }, /redirects\(\) rule 0: `destination` must be a non-empty string \(got a function\)/);
  await rejects({ rewrites: () => [{ source: "/a", destination: "b" }] }, /rewrites\(\) rule 0: `destination` does not start with/);
  await rejects({ rewrites: () => ({ afterFiles: [{ source: "/a", destination: "/b", regex: "x" }] }) }, /rewrites\(\) afterFiles rule 0: invalid field: `regex`/);
  await rejects({ rewrites: () => ({ fallbacks: [] }) }, /rewrites\(\) returned an object with invalid field: `fallbacks`/);
  await rejects({ rewrites: () => [{ source: "/a", destination: "/b", has: [{ type: "host" }] }] }, /rewrites\(\) rule 0: `has\[0\]`\.value is required for the host type/);
  await rejects({ headers: () => undefined }, /headers\(\) must return an array \(got undefined\)/);
  await rejects({ headers: () => [undefined] }, /headers\(\) rule 0: it's undefined, not an object/);
  // All three start before any is awaited, as Next.js's Promise.all: functions that wait on each other build.
  let release: (value: string) => void = () => {};
  const shared = new Promise<string>((resolve) => (release = resolve));
  const coordinated = await bakeNextConfig({
    async headers() {
      return [{ source: "/", headers: [{ key: "x-shared", value: await shared }] }];
    },
    async rewrites() {
      release("from-rewrites");
      return [];
    },
  } as never);
  assert.deepEqual(coordinated["headers"], [{ source: "/", headers: [{ key: "x-shared", value: "from-rewrites" }] }]);
  // Called in Next.js's order: headers, rewrites, redirects.
  const order: string[] = [];
  await bakeNextConfig({ redirects: () => (order.push("redirects"), []), rewrites: () => (order.push("rewrites"), []), headers: () => (order.push("headers"), []) } as never);
  assert.deepEqual(order, ["headers", "rewrites", "redirects"]);
  // The first to reject fails the build at once, named, as Promise.all does: a pending one isn't waited for.
  const first = new Error("headers broke");
  await assert.rejects(
    bakeNextConfig({ headers: () => Promise.reject(first), rewrites: () => new Promise(() => {}) } as never),
    (error: Error) => error.message === "next.config's headers() failed when the app builds: headers broke" && error.cause === first,
  );
  // When all return, every rule that fails is named.
  await assert.rejects(
    bakeNextConfig({ redirects: () => [{ source: "/a" }], headers: () => [{ source: "a", headers: [{ key: "x", value: "1" }] }] } as never),
    (error: Error) => error.message === "next.config's headers() rule 0: `source` must be a string starting with / (got a string)\nnext.config's redirects() rule 0: `destination` is missing (a non-empty string)",
  );
  // Next.js's pattern checks (path-to-regexp 6.3.0, as it vendors it): a source that doesn't parse, a destination's
  // unnamed or unknown parameter. A has's named group, or its key, is a parameter the destination may use.
  await rejects({ headers: () => [{ source: "/:path(", headers: [{ key: "x", value: "1" }] }] }, /headers\(\) rule 0: `source` parse failed \(Unbalanced pattern at 6\)/);
  await rejects({ headers: () => [{ source: "/a/(foo", headers: [{ key: "x", value: "1" }] }] }, /`source` parse failed/);
  await rejects({ rewrites: () => [{ source: "/:a:b", destination: "/" }] }, /`source` parse failed \(Must have text between two parameters/);
  await rejects({ rewrites: () => [{ source: "/(.*)", destination: "/x/:0" }] }, /rewrites\(\) rule 0: `destination` has unnamed params :0/);
  await rejects({ redirects: () => [{ source: "/blog/:slug", destination: "/news/:id", permanent: true }] }, /redirects\(\) rule 0: `destination` has segments not in `source` or `has` \(id\)/);
  assert.deepEqual(
    (await bakeNextConfig({ rewrites: () => [{ source: "/blog/:slug", destination: "/p/:slug/:lang/:tenant", has: [{ type: "cookie", key: "lang" }, { type: "host", value: "(?<tenant>.*)\\.example\\.com" }] }] } as never))["rewrites"],
    [{ source: "/blog/:slug", destination: "/p/:slug/:lang/:tenant", has: [{ type: "cookie", key: "lang" }, { type: "host", value: "(?<tenant>.*)\\.example\\.com" }] }],
  );
  // Patterns Next.js accepts: a repeated parameter, a custom pattern, a group, an external destination.
  for (const rule of [{ source: "/docs/:path*", destination: "/d/:path*" }, { source: "/:lang(en|de)/x", destination: "/x?l=:lang" }, { source: "/old{/:rest}?", destination: "/" }, { source: "/ext/:p", destination: "https://example.com/:q" }])
    await bakeNextConfig({ rewrites: () => [rule] } as never);
  // A falsy statusCode is no statusCode, as Next.js reads it: permanent decides, and is then required.
  assert.deepEqual((await bakeNextConfig({ redirects: () => [{ source: "/a", destination: "/b", statusCode: 0, permanent: true }, { source: "/c", destination: "/d", statusCode: null, permanent: false }] } as never))["redirects"], [{ source: "/a", destination: "/b", permanent: true }, { source: "/c", destination: "/d", permanent: false }]);
  await rejects({ redirects: () => [{ source: "/a", destination: "/b", statusCode: 0 }] }, /redirects\(\) rule 0: `permanent` is missing/);
  await rejects({ redirects: () => [{ source: "/a", destination: "/b", statusCode: "308" }] }, /`statusCode` must be one of/);
  // Checked again with basePath in front, as Next.js's processRoutes does: only then over the limit.
  // The source's regex is its length plus 12 (^, the escaped first /, the optional trailing delimiter); "/docs-base"
  // adds 11.
  const long = "/" + "a".repeat(4080);
  await bakeNextConfig({ rewrites: () => [{ source: long, destination: "/" }] } as never);
  await rejects({ basePath: "/docs-base", rewrites: () => [{ source: long, destination: "/" }] }, /rewrites\(\) rule 0: `source` exceeds max built length of 4096, with basePath "\/docs-base" in front/);
  await bakeNextConfig({ basePath: "/docs-base", rewrites: () => [{ source: long, destination: "https://example.com/", basePath: false }] } as never);
  // A phase that's null, undefined, false or empty is empty, and only a non-empty fallback is warned about.
  assert.deepEqual((await bakeNextConfig({ rewrites: () => ({ beforeFiles: false, afterFiles: 0, fallback: "" }) } as never))["rewrites"], {});
  await rejects({ rewrites: () => ({ beforeFiles: true }) }, /rewrites\(\) beforeFiles must return an array \(got a boolean\)/);
  const phases = await bakeNextConfig({ rewrites: () => ({ beforeFiles: null, afterFiles: undefined, fallback: null }) } as never);
  assert.deepEqual(phases["rewrites"], {});
  assert.deepEqual(bakeWarnings(phases), []);
  assert.deepEqual(bakeWarnings(await bakeNextConfig({ rewrites: () => ({ afterFiles: [{ source: "/a", destination: "/b" }], fallback: [] }) } as never)), []);
  // fallback rules are kept, and the build says they aren't applied yet, rule by rule.
  const fallback = await bakeNextConfig({ rewrites: () => ({ fallback: [{ source: "/:path*", destination: "https://old.example/:path*" }] }) } as never);
  assert.deepEqual(bakeWarnings(fallback), ["next.config's rewrites() returned 1 fallback rule, which the migrated app doesn't apply yet (those URLs answer 404): /:path* -> https://old.example/:path*"]);
  assert.deepEqual(bakeWarnings({ rewrites: [{ source: "/a", destination: "/b" }] }), []);
  // The module is the server's: the browser's environment can't resolve it, and the error names the importer.
  const plugin = nextConfigAtBuild(async () => ({ default: {} }));
  const resolveId = plugin.resolveId as unknown as (this: unknown, id: string, importer?: string, options?: object) => unknown;
  const context = (consumer: string, name: string) => ({ environment: { name, config: { consumer } }, error(message: string) { throw new Error(message); } });
  assert.throws(() => resolveId.call(context("client", "client"), "virtual:next-to-start/config", "/app/src/leak.tsx", {}), (error: Error) => error.message === clientImportError("/app/src/leak.tsx", "client"));
  assert.match(clientImportError("/app/src/leak.tsx", "client"), /server-only, but \/app\/src\/leak\.tsx imports it in the browser's bundle/);
  assert.equal(resolveId.call(context("server", "ssr"), "virtual:next-to-start/config", "/app/src/server.ts", {}), "\0virtual:next-to-start/config");
  assert.equal(resolveId.call(context("server", "ssr"), "other", undefined, {}), undefined);
});

// the fixture shape: the root layout computes <html lang dir>, so the root route's beforeLoad calls its
// loadDocumentAttributes server function on every client navigation. A client navigation to a URL no page matches
// renders the root layout around the 404 (as Next.js does), so that call must run; a nested layout's functions,
// which don't render there, stay refused.
test("a client navigation to a URL no page matches runs the root route's functions (the root renders around the 404), and nothing deeper", async () => {
  const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
  const { pageChecks, refusalDetail } = await import("../stand-ins/next/request.ts");
  const page = { options: { staticData: { nextToStartPage: true } } };
  const router = {
    routesById: {
      __root__: { fullPath: "/", children: true },
      "/": { fullPath: "/", ...page },
      "/docs": { fullPath: "/docs", children: true },
      "/docs/a/": { fullPath: "/docs/a/", ...page },
    },
    getMatchedRoutes(pathname: string) {
      if (pathname === "/") return [[{ id: "__root__" }, { id: "/" }], {}, { id: "/" }] as const;
      if (pathname === "/docs/a") return [[{ id: "__root__" }, { id: "/docs" }, { id: "/docs/a/" }], {}, { id: "/docs/a/" }] as const;
      // The router's fuzzy match for any other URL: the deepest layout it can, marked "**".
      if (pathname.startsWith("/docs/")) return [[{ id: "__root__" }, { id: "/docs" }], { "**": pathname.slice("/docs/".length) }, { id: "/docs" }] as const;
      return [[{ id: "__root__" }], { "**": pathname.slice(1) }, { id: "__root__" }] as const;
    },
    // As the app's router builds paths (trailingSlash: "never").
    buildLocation({ to }: { to: string }) {
      return { pathname: to === "/" ? "/" : to.replace(/\/$/, "") };
    },
  };
  (globalThis as { __nextToStartServerFunctionPages?: unknown }).__nextToStartServerFunctionPages = {
    routes: { "src/routes/__root.tsx": "__root__", "src/routes/index.tsx": "/", "src/routes/docs/route.tsx": "/docs", "src/routes/docs/a/index.tsx": "/docs/a/" },
    actions: {},
  };
  await runNextPipeline(new Request("http://app.test/_serverFn/x"), { config: {} }, () => new Response("fn"));
  const call = (hint: string | null, filename: string) =>
    pageChecks(new Request("http://app.test/_serverFn/x", { headers: hint === null ? {} : { [PAGE_LOCATION_HEADER]: hint } }), { filename, params: {}, router: router as never });
  const refused = (error: unknown) => (assert.match(refusalDetail(error) ?? "", /isn't part of the page|params don't name|no page is served/), true);
  // The root's loadDocumentAttributes for a navigation to /nope and to /docs/nope: runs (Next.js renders the root layout there).
  for (const hint of ["/nope", "/docs/nope", "/nope?x=1"]) assert.equal((await call(hint, "src/routes/__root.tsx")).redirect, null, hint);
  // A page under it: unchanged.
  assert.equal((await call("/docs/a", "src/routes/__root.tsx")).redirect, null);
  // A nested layout's function on an unmatched URL under it: refused (only the root renders around the 404).
  await assert.rejects(call("/docs/nope", "src/routes/docs/route.tsx"), refused);
  // No hint, or one that isn't a URL of this app: refused, root or not.
  for (const hint of [null, "//evil.example/nope", "https://evil.example/nope"]) await assert.rejects(call(hint, "src/routes/__root.tsx"), refused, String(hint));
  (globalThis as { __nextToStartServerFunctionPages?: unknown }).__nextToStartServerFunctionPages = undefined;
});

// The fixture: the root route's beforeLoad calls loadDocumentAttributes() (no params) on every client navigation, and
// a layout's function gets its own params; the hint is the page being loaded, whose match has more params. A route
// function is the page's when the page's match includes its route and the params ITS route declares agree; the
// page's other params aren't the function's to disagree about.
test("a route function runs for a page under it whatever params the page adds, and only with its own params agreeing", async () => {
  const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
  const { pageChecks, refusalDetail } = await import("../stand-ins/next/request.ts");
  const page = { options: { staticData: { nextToStartPage: true } } };
  const splat = { options: { staticData: { nextToStartPage: "splat" } } };
  const routesById: Record<string, { fullPath: string; children?: true; options?: unknown }> = {
    __root__: { fullPath: "/", children: true },
    "/groups/$groupId": { fullPath: "/groups/$groupId", children: true },
    "/groups/$groupId/": { fullPath: "/groups/$groupId/", ...page },
    "/groups/$groupId/expenses/$expenseId/": { fullPath: "/groups/$groupId/expenses/$expenseId/", ...page },
    "/p/$id": { fullPath: "/p/$id", children: true },
    "/p/$id/q/$qid/": { fullPath: "/p/$id/q/$qid/", ...page },
    "/docs": { fullPath: "/docs", children: true },
    "/docs/$": { fullPath: "/docs/$", ...splat },
    "/opt/": { fullPath: "/opt/", ...page },
    "/opt/$": { fullPath: "/opt/$", ...page },
  };
  // Pages, deepest first: [id, its layouts, pattern].
  const pages: [string, string[], RegExp, string[]][] = [
    ["/groups/$groupId/expenses/$expenseId/", ["/groups/$groupId"], /^\/groups\/([^/]+)\/expenses\/([^/]+)$/, ["groupId", "expenseId"]],
    ["/groups/$groupId/", ["/groups/$groupId"], /^\/groups\/([^/]+)$/, ["groupId"]],
    ["/p/$id/q/$qid/", ["/p/$id"], /^\/p\/([^/]+)\/q\/([^/]+)$/, ["id", "qid"]],
    ["/docs/$", ["/docs"], /^\/docs\/(.+)$/, ["_splat"]],
    ["/opt/", [], /^\/opt$/, []],
    ["/opt/$", [], /^\/opt\/(.+)$/, ["_splat"]],
  ];
  const router = {
    routesById,
    getMatchedRoutes(pathname: string) {
      for (const [id, layouts, pattern, names] of pages) {
        const m = pattern.exec(pathname);
        if (!m) continue;
        const params: Record<string, string> = Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1] ?? "")]));
        if ("_splat" in params) params["*"] = params["_splat"] ?? "";
        return [[{ id: "__root__" }, ...layouts.map((l) => ({ id: l })), { id }], params, { id }] as const;
      }
      return [[{ id: "__root__" }], { "**": pathname.slice(1) }, { id: "__root__" }] as const;
    },
    buildLocation({ to, params }: { to: string; params: Record<string, string> }) {
      const path = to.replace(/\$([A-Za-z]+)/g, (_, n: string) => encodeURIComponent(params[n] ?? "")).replace(/\/\$$/, `/${params["_splat"] ?? ""}`).replace(/\/$/, "");
      return { pathname: path || "/" };
    },
  };
  (globalThis as { __nextToStartServerFunctionPages?: unknown }).__nextToStartServerFunctionPages = {
    routes: {
      "src/routes/__root.tsx": "__root__",
      "src/routes/groups/$groupId/route.tsx": "/groups/$groupId",
      "src/routes/groups/$groupId/index.tsx": "/groups/$groupId/",
      "src/routes/groups/$groupId/expenses/$expenseId/index.tsx": "/groups/$groupId/expenses/$expenseId/",
      "src/routes/p/$id/route.tsx": "/p/$id",
      "src/routes/p/$id/q/$qid/index.tsx": "/p/$id/q/$qid/",
      "src/routes/docs/route.tsx": "/docs",
      "src/routes/docs/$.tsx": "/docs/$",
      "src/routes/opt/index.tsx": "/opt/",
      "src/routes/opt/$.tsx": "/opt/$",
    },
    actions: {},
  };
  await runNextPipeline(new Request("http://app.test/_serverFn/x"), { config: {} }, () => new Response("fn"));
  const call = (hint: string, filename: string, params?: Record<string, string>) =>
    pageChecks(new Request("http://app.test/_serverFn/x", { headers: { [PAGE_LOCATION_HEADER]: hint } }), { filename, params, router: router as never });
  const runs = async (hint: string, filename: string, params?: Record<string, string>) => assert.equal((await call(hint, filename, params)).redirect, null, `${filename} ${JSON.stringify(params ?? {})} for ${hint}`);
  const refused = async (hint: string, filename: string, params?: Record<string, string>) =>
    assert.rejects(call(hint, filename, params), (error: unknown) => (assert.ok(refusalDetail(error), String(error)), true), `${filename} ${JSON.stringify(params ?? {})} for ${hint}`);
  const root = "src/routes/__root.tsx";
  const groupLayout = "src/routes/groups/$groupId/route.tsx";
  // The root's loadDocumentAttributes() (no params) for a client navigation to a page with params.
  await runs("/groups/g1", root);
  await runs("/groups/g1/expenses/e1", root);
  // A layout with fewer params than the page under it: its own params agree, the page's others don't matter.
  await runs("/groups/g1/expenses/e1", groupLayout, { groupId: "g1" });
  await runs("/groups/g1/expenses/e1", groupLayout, { groupId: "g1", expenseId: "e1" });
  // ...but a call claiming another value of its own param is refused.
  await refused("/groups/g1/expenses/e1", groupLayout, { groupId: "x" });
  await refused("/groups/g1/expenses/e1", groupLayout, {});
  // The same param name at two levels (/p/[id] around /p/[id]/q/[qid]): the layout's id must be the page's.
  await runs("/p/1/q/2", "src/routes/p/$id/route.tsx", { id: "1" });
  await refused("/p/1/q/2", "src/routes/p/$id/route.tsx", { id: "2" });
  // A page's own function: every param it declares (unchanged).
  await runs("/groups/g1/expenses/e1", "src/routes/groups/$groupId/expenses/$expenseId/index.tsx", { groupId: "g1", expenseId: "e1" });
  // A layout around a catch-all: the splat is the page's, not the layout's.
  await runs("/docs/a/b", "src/routes/docs/route.tsx", {});
  await runs("/docs/a/b", "src/routes/docs/$.tsx", { _splat: "a/b" });
  // An optional catch-all with no segments, and with some.
  await runs("/opt", root);
  await runs("/opt", "src/routes/opt/index.tsx", {});
  await runs("/opt/x", "src/routes/opt/$.tsx", { _splat: "x" });
  // A function of a route the hinted page doesn't include: refused, whatever its params.
  await refused("/docs/a", groupLayout, { groupId: "g1" });
  await refused("/groups/g1", "src/routes/docs/route.tsx", {});
  (globalThis as { __nextToStartServerFunctionPages?: unknown }).__nextToStartServerFunctionPages = undefined;
});

// A server action or loader called from an unprefixed URL is routed as Next.js routes an action posted to the page:
// the proxy's rewrite and prefix, then next.config's rewrites. The proxy runs once for the call, seeing its method
// and headers. A page whose proxy now routes under another prefix reloads the document, where the router gets it.
test("a call's page is routed through the proxy rewrite and prefix, and a changed prefix reloads the document", async () => {
  const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
  const { pageChecks, refusalDetail } = await import("../stand-ins/next/request.ts");
  const runs: { method: string; path: string; accept: string | null }[] = [];
  const locales = ["en", "fr"];
  const proxy = (request: InstanceType<typeof NextRequest>) => {
    const { pathname } = request.nextUrl;
    runs.push({ method: request.method, path: pathname, accept: request.headers.get("accept") });
    if (pathname === "/forbidden") return new Response("no", { status: 403 });
    if (pathname === "/away") return NextResponse.rewrite("https://elsewhere.example/page");
    const first = pathname.split("/")[1] ?? "";
    const locale = request.cookies.get("locale")?.value ?? "en";
    if (locales.includes(first)) {
      if (first === locale) return NextResponse.next();
      const response = NextResponse.redirect(new URL(pathname.slice(first.length + 1) || "/", request.url));
      response.cookies.set("locale", first);
      return response;
    }
    const response = NextResponse.rewrite(new URL(`/${locale}${pathname === "/" ? "" : pathname}`, request.url));
    response.cookies.set("seen", "1");
    return response;
  };
  const router = testRouter({
    __root__: "/",
    "/$locale": "/$locale",
    "/$locale/": "/$locale/",
    "/$locale/about/": "/$locale/about/",
    "/$locale/other/": "/$locale/other/",
  });
  (globalThis as { __nextToStartServerFunctionPages?: unknown }).__nextToStartServerFunctionPages = {
    routes: {
      "src/routes/__root.tsx": "__root__",
      "src/routes/$locale/route.tsx": "/$locale",
      "src/routes/$locale/index.tsx": "/$locale/",
      "src/routes/$locale/about/index.tsx": "/$locale/about/",
      "src/routes/$locale/other/index.tsx": "/$locale/other/",
    },
    actions: {
      "app/[locale]/actions.ts#ping$fn": ["src/routes/$locale/route.tsx"],
      "app/[locale]/about/actions.ts#about$fn": ["src/routes/$locale/about/index.tsx"],
    },
  };
  const marked = ((globalThis as { __nextToStartActionIds?: Set<string> }).__nextToStartActionIds ??= new Set<string>());
  for (const id of ["ping", "about"]) marked.add(`id-${id}`);
  const rpc = "http://app.test/_serverFn/abc";
  await runNextPipeline(
    new Request(rpc),
    { config: { rewrites: async () => [{ source: "/cfg", destination: "/en/about" }] }, proxy: proxy as never },
    () => new Response("fn"),
  );
  const call = (hint: string, filename: string, more: { name?: string; id?: string; params?: Record<string, string>; cookie?: string } = {}) =>
    pageChecks(new Request(rpc, { method: "POST", headers: { [PAGE_LOCATION_HEADER]: hint, accept: "text/x-component", ...(more.cookie ? { cookie: more.cookie } : {}) } }), {
      id: more.id,
      filename,
      name: more.name,
      params: more.params ?? {},
      router: router as never,
    });
  const ping = { name: "ping$fn", id: "id-ping" };
  const about = { name: "about$fn", id: "id-about" };
  const refusedBy = (why: RegExp) => (error: unknown) => (assert.match(refusalDetail(error) ?? "", why), true);
  // The locale layout's action from unprefixed and prefixed URLs, and with another locale's cookie.
  for (const [hint, cookie] of [["/", ""], ["/about", ""], ["/en/about", ""], ["/about", "locale=fr"], ["/fr/about", "locale=fr"]] as const) {
    runs.length = 0;
    const checked = await call(hint, "app/[locale]/actions.ts", { ...ping, cookie });
    assert.equal(checked.redirect, null, hint);
    assert.equal(runs.length, 1, `${hint}: proxy.ts runs once per call`);
    assert.deepEqual([runs[0]?.method, runs[0]?.path, runs[0]?.accept], ["POST", hint, "text/x-component"], `${hint}: the proxy sees the action as Next.js posts it`);
  }
  // Its Set-Cookie reaches the call's answer.
  assert.match((await call("/about", "app/[locale]/actions.ts", ping)).responseHeaders.get("set-cookie") ?? "", /seen=1/);
  // A page's action only from that page, rewritten or not; next.config's rewrite counts as the proxy's does.
  assert.equal((await call("/about", "app/[locale]/about/actions.ts", about)).redirect, null);
  assert.equal((await call("/cfg", "app/[locale]/about/actions.ts", { ...about, cookie: "locale=en" })).redirect, null);
  for (const hint of ["/", "/other"]) await assert.rejects(call(hint, "app/[locale]/about/actions.ts", about), refusedBy(/isn't part of the page/), hint);
  // The locale layout's loader, called for the page "/" with the route's params, by a router that adds /en.
  const en = "__next_path_prefix=%2Fen";
  runs.length = 0;
  assert.equal((await call("/", "src/routes/$locale/route.tsx", { params: { locale: "en" }, cookie: en })).redirect, null);
  assert.equal(runs.length, 1);
  // Switching to French navigates to /fr/about: the proxy redirects it to /about and stores the fr cookie.
  const french = await call("/fr/about", "src/routes/$locale/about/index.tsx", { params: { locale: "fr" }, cookie: `locale=en; ${en}` });
  assert.equal(french.redirect, "307 /about");
  assert.match(french.responseHeaders.get("set-cookie") ?? "", /locale=fr/);
  // The page now routes under /fr while the browser's router still adds /en: the document is reloaded, and once the
  // router's cookie follows the new prefix the loader runs.
  assert.equal((await call("/about", "src/routes/$locale/about/index.tsx", { params: { locale: "en" }, cookie: `locale=fr; ${en}` })).redirect, "reload /about");
  assert.equal((await call("/about", "src/routes/$locale/about/index.tsx", { params: { locale: "fr" }, cookie: "locale=fr; __next_path_prefix=%2Ffr" })).redirect, null);
  // A page that isn't a route of the app: an external rewrite is refused; the proxy's own answer is passed on.
  await assert.rejects(call("/away", "app/[locale]/actions.ts", ping), refusedBy(/isn't a route/));
  (globalThis as { __nextToStartServerFunctionPages?: { actions: Record<string, string[]> } }).__nextToStartServerFunctionPages!.actions["app/forbidden.ts#guarded$fn"] = ["src/routes/__root.tsx"];
  marked.add("id-guarded");
  await assert.rejects(call("/forbidden", "app/forbidden.ts", { name: "guarded$fn", id: "id-guarded" }), /proxy\.ts answered 403/);
  (globalThis as { __nextToStartServerFunctionPages?: unknown }).__nextToStartServerFunctionPages = undefined;
});

test("mounted page loads apply destination redirects and proxy headers just like documents", async () => {
  const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
  const { pageChecks } = await import("../stand-ins/next/request.ts");
  const router = testRouter({ __root__: "/", "/news/": "/news/" });
  const filename = "src/routes/news/index.tsx";
  const state = globalThis as { __nextToStartServerFunctionPages?: unknown };
  const previous = state.__nextToStartServerFunctionPages;
  state.__nextToStartServerFunctionPages = { routes: { [filename]: "/news/" }, actions: {} };
  const paths: string[] = [];
  const proxy = (request: InstanceType<typeof NextRequest>) => {
    paths.push(request.nextUrl.pathname);
    if (request.nextUrl.pathname === "/read/news") {
      const first = NextResponse.rewrite(new URL(`/news${request.nextUrl.search}`, request.url));
      first.cookies.set("front", "yes");
      return first;
    }
    if (request.nextUrl.searchParams.has("archive")) return NextResponse.rewrite(new URL("/archive", request.url));
    if (!request.cookies.has("edition")) return NextResponse.redirect(new URL("/choose", request.url));
    const headers = new Headers(request.headers);
    headers.set("x-section", "news");
    const second = NextResponse.next({ request: { headers } });
    second.cookies.set("section", "news");
    return second;
  };
  const call = (cookie: string, hint = "/read/news") => pageChecks(new Request("http://app.test/_serverFn/read", {
    method: "POST", headers: { [PAGE_LOCATION_HEADER]: hint, cookie, "x-middleware-subrequest": "proxy:proxy:proxy:proxy:proxy" },
  }), { filename, params: {}, router: router as never });
  try {
    await runNextPipeline(new Request("http://app.test/_serverFn/read"), { config: {}, proxy: proxy as never }, () => new Response("ok"));
    assert.match((await call("")).redirect ?? "", /reload .*\/choose$/);
    assert.match((await call("", "/news")).redirect ?? "", /choose$/);
    const loaded = await call("edition=local");
    assert.equal(loaded.redirect, null);
    assert.equal(loaded.headers.get("x-section"), null);
    assert.equal((await call("edition=local", "/news")).headers.get("x-section"), "news");
    assert.deepEqual(loaded.responseHeaders.getSetCookie().map(line => line.split(";")[0]), ["front=yes"]);
    assert.equal((await call("", "/read/news?archive=1")).redirect, "reload /read/news?archive=1");
    assert.deepEqual(paths, ["/read/news", "/news", "/news", "/read/news", "/news", "/news", "/read/news", "/news"]);
  } finally {
    state.__nextToStartServerFunctionPages = previous;
  }
});

test("a prefix is added only where the rewritten URL is a page, so another locale's URL reaches the server", async () => {
  const server = `data:text/javascript,${encodeURIComponent(`
    export const getRequest = () => new Request("https://example.com/", { headers: { "x-next-path-prefix": "/en" } });
  `)}`;
  const guard = `data:text/javascript,${encodeURIComponent(`
    export const createIsomorphicFn = () => ({ server: (fn) => ({ client: () => fn }) });
  `)}`;
  registerHooks({
    resolve(specifier, context, next) {
      if (/\/stand-ins\/path-prefix\.ts$/.test(context.parentURL ?? "")) {
        if (specifier === "@tanstack/react-start/server") return { url: server, shortCircuit: true };
        if (specifier === "@tanstack/react-start") return { url: guard, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
  const { setPathPrefixRouter, pathPrefixRewrite } = await import("../stand-ins/path-prefix.ts");
  const page = { options: { staticData: { nextToStartPage: true } } };
  const routesById = {
    __root__: { fullPath: "/" },
    "/$locale": { fullPath: "/$locale", children: true },
    "/$locale/": { fullPath: "/$locale/", ...page },
    "/$locale/about/": { fullPath: "/$locale/about/", ...page },
  };
  const match = (pathname: string) => {
    const parts = pathname.split("/").filter(Boolean);
    if (parts.length === 1 && parts[0] === "en") return [[{ id: "__root__" }, { id: "/$locale" }, { id: "/$locale/" }], { locale: "en" }, { id: "/$locale/" }] as const;
    if (parts.length === 2 && (parts[0] === "en" || parts[0] === "fr") && parts[1] === "about") {
      return [[{ id: "__root__" }, { id: "/$locale" }, { id: "/$locale/about/" }], { locale: parts[0] }, { id: "/$locale/about/" }] as const;
    }
    if (parts.length === 2 && parts[1] === "about") {
      return [[{ id: "__root__" }, { id: "/$locale" }, { id: "/$locale/about/" }], { locale: "en" }, { id: "/$locale/about/" }] as const;
    }
    return [[{ id: "__root__" }], { "**": pathname.slice(1) }, { id: "__root__" }] as const;
  };
  setPathPrefixRouter({ routesById, getMatchedRoutes: match });
  const rewrite = pathPrefixRewrite()!;
  const run = (pathname: string) => {
    const url = new URL(`https://example.com${pathname}`);
    const input = rewrite.input!({ url } as never) ?? url;
    const output = rewrite.output!({ url: new URL(input.href) } as never) ?? new URL(input.href);
    return [new URL((input as URL).href).pathname, new URL((output as URL).href).pathname];
  };
  assert.deepEqual(run("/about"), ["/en/about", "/about"]);
  // /fr/about is a page as written and not under /en: left for proxy.ts, which redirects it and stores the locale.
  assert.deepEqual(run("/fr/about"), ["/fr/about", "/fr/about"]);
  assert.deepEqual(run("/en/about"), ["/en/about", "/about"]);
  assert.deepEqual(run("/unknown"), ["/en/unknown", "/unknown"]);
});

test("nested custom source groups agree with Next and preserve rewrite exclusions", async () => {
  const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
    pathToRegexp(source: string, keys: unknown[], options: { sensitive: boolean }): RegExp;
  };
  const source = "/:path((?!(?:en|ja)(?:/|$)|api/|internal/)[^.]+)";
  const escaped = String.raw`/guide/:part((?:x\(y\)|z)[a-z]?)`;
  for (const [pattern, cases] of [
    [source, ["/docs", "/docs/a", "/apiname", "/api/health", "/en", "/en/a", "/ja", "/ja/docs", "/internal/key", "/docs.md", "/"]],
    [escaped, ["/guide/x(y)", "/guide/x(y)z", "/guide/zx", "/guide/x", "/guide/X(y)"]],
  ] as const) {
    const stock = pathToRegexp(pattern, [], { sensitive: true });
    const moved = compileSource(pattern).regex;
    for (const path of cases) {
      const a = stock.exec(path);
      const b = moved.exec(path);
      assert.deepEqual(b ? Array.from(b) : null, a ? Array.from(a) : null, `${pattern} ${path}`);
    }
  }
  assert.throws(() => compileSource("/:section((?:broken)"), /Unbalanced Next.js source pattern/);
  for (const [url, expected] of [
    ["/docs/a", "/en/docs/a"], ["/api/health", "/api/health"], ["/en/docs", "/en/docs"],
    ["/internal/key", "/internal/key"], ["/docs.md", "/docs.md"],
  ]) {
    const response = await runNextPipeline(new Request("https://example.invalid" + url), {
      config: { rewrites: async () => ({ beforeFiles: [{ source, destination: "/en/:path" }] }) },
    }, request => Promise.resolve(new Response(new URL(request.url).pathname)));
    assert.equal(await response.text(), expected, url);
  }
});

test("only a direct proxy rewrite stripping a public mount from an HTML page hands it to hydration", async () => {
  const routes = testRouter({ __root__: "/", "/catalog/": "/catalog/", "/api/": "/api/" });
  Object.assign(routes.routesById["/catalog/"]!, { options: { staticData: { nextToStartPage: true } } });
  Object.assign(routes.routesById["/api/"]!, { options: {} });
  const once = async (path: string, accept = "text/html") => {
    const response = await runNextPipeline(new Request("https://example.invalid" + path, { headers: { accept } }), {
      config: {},
      configPageRouter: async () => routes as never,
      proxy(request) {
        const url = new URL(request.url);
        if (!url.pathname.startsWith("/market/")) return NextResponse.next();
        url.pathname = url.pathname.slice("/market".length);
        if (url.searchParams.has("replace")) url.search = "";
        return NextResponse.rewrite(url);
      },
    }, (request, mount) => Response.json([new URL(request.url).pathname, mount]));
    assert.equal(response.headers.get("set-cookie"), null);
    return response.json();
  };
  assert.deepEqual(await once("/market/catalog?color=green"), ["/catalog", "/market"]);
  assert.deepEqual(await once("/market/api"), ["/api", null]);
  assert.deepEqual(await once("/market/missing"), ["/missing", null]);
  assert.deepEqual(await once("/market/catalog?replace=1"), ["/catalog", null]);
  assert.deepEqual(await once("/market/catalog", "application/json"), ["/catalog", null]);
  assert.deepEqual(await once("/catalog?nextToStartPublicMount=/market"), ["/catalog", null]);
});

test("direct config prefix rewrites keep HTML public URLs only for a proved destination page", async () => {
  const routes = testRouter({ __root__: "/", "/en/about/": "/en/about/", "/en/api/": "/en/api/" });
  Object.assign(routes.routesById["/en/about/"]!, { options: { staticData: { nextToStartPage: true } } });
  Object.assign(routes.routesById["/en/api/"]!, { options: {} });
  const configPageRouter = async () => routes as never;
  const once = async (path: string, opts: { headers?: Record<string, string>; destination?: string; after?: string; method?: string } = {}) => {
    const observed: string[] = [];
    const response = await runNextPipeline(new Request("https://example.invalid" + path, {
      method: opts.method ?? "GET", headers: { accept: "text/html", "x-next-path-prefix": "/forged", ...opts.headers },
    }), {
      config: { rewrites: async () => ({
        beforeFiles: [{ source: "/:path", destination: opts.destination ?? "/en/:path" }],
        ...(opts.after ? { afterFiles: [{ source: "/en/:path", destination: opts.after }] } : {}),
      }) }, configPageRouter,
    }, request => {
      observed.push(new URL(request.url).pathname, request.headers.get("x-next-path-prefix") ?? "");
      return new Response("ok");
    });
    return [observed, response.headers.get("set-cookie")] as const;
  };
  assert.deepEqual(await once("/about"), [["/about", "/en"], "__next_path_prefix=%2Fen; Path=/; SameSite=Lax"]);
  assert.deepEqual(await once("/api"), [["/en/api", ""], null], "route handler is not a document route");
  assert.deepEqual(await once("/missing"), [["/en/missing", ""], null], "unknown route keeps normal policy");
  assert.deepEqual(await once("/about", { method: "POST" }), [["/en/about", ""], null]);
  assert.deepEqual(await once("/about", { headers: { accept: "application/json" } }), [["/en/about", ""], null]);
  assert.deepEqual(await once("/about?keep=1"), [["/en/about", ""], null], "query-changing rule has no prefix projection");
  assert.deepEqual(await once("/about", { after: "/somewhere" }), await once("/about"), "a static beforeFiles destination wins over afterFiles");
  assert.deepEqual(await once("/missing", { after: "/somewhere" }), [["/somewhere", ""], null]);
});

test("a config locale prefix is routing context, not authority to call another page's action", async () => {
  const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
  const { pageChecks } = await import("../stand-ins/next/request.ts");
  const globals = globalThis as {
    __nextToStartServerFunctionPages?: unknown;
    __nextToStartActionIds?: Set<string>;
  };
  const previous = globals.__nextToStartServerFunctionPages;
  const actions = globals.__nextToStartActionIds ??= new Set();
  actions.add("config-prefix-demo");
  globals.__nextToStartServerFunctionPages = {
    routes: { "src/routes/en/docs/index.tsx": "/en/docs/" },
    actions: { "app/docs/actions.ts#save$fn": ["src/routes/en/docs/index.tsx"] },
  };
  try {
    const rpc = "https://example.invalid/_serverFn/test";
    const router = testRouter({ __root__: "/", "/en/docs/": "/en/docs/", "/en/other/": "/en/other/" });
    await runNextPipeline(new Request(rpc), {
      config: { rewrites: async () => ({ beforeFiles: [
        { source: "/:path((?!en/).+)", destination: "/en/:path" },
      ] }) },
    }, () => new Response("registered"));
    const check = (page: string) => pageChecks(new Request(rpc, {
      method: "POST", headers: { [PAGE_LOCATION_HEADER]: page, cookie: "__next_path_prefix=%2Fen" },
    }), { id: "config-prefix-demo", name: "save$fn", filename: "app/docs/actions.ts", router: router as never });
    assert.equal((await check("/docs")).redirect, null);
    await assert.rejects(check("/other"), /Server action not found/);
    await assert.rejects(check("https://outside.invalid/docs"), /Server action not found/);
  } finally {
    globals.__nextToStartServerFunctionPages = previous;
    actions.delete("config-prefix-demo");
  }
});

test("page redirects before HTML rendering keep the live document cache policy", async () => {
  const { redirect } = await import("@tanstack/react-router");
  const { blockingRouteWork, documentAttributesWork, recoverRouteWork } = await import("../stand-ins/route-work.ts");
  const policy = "private, no-cache, no-store, max-age=0, must-revalidate";
  for (const load of [blockingRouteWork, documentAttributesWork, (work: () => Promise<never>) => recoverRouteWork(work, false)]) {
    for (const statusCode of [307, 308]) {
      for (const cache of [undefined, "private, max-age=10"]) {
        const headers = new Headers({ "content-type": "text/plain" });
        if (cache) headers.set("cache-control", cache);
        const response = redirect({ href: "/welcome", headers, statusCode });
        await assert.rejects(load(async () => { throw response; }), error => error === response);
        assert.equal(response.headers.get("cache-control"), cache ?? policy);
        assert.equal(response.headers.get("content-type"), "text/plain");
      }
    }
  }
});

test("default page redirect MIME preserves the Location and explicit headers", async () => {
  const { defaultPageRedirectType } = await import("../stand-ins/page-redirect-headers.ts");
  const implicit = new Headers({ location: "/learn" });
  defaultPageRedirectType(implicit, 307);
  assert.equal(implicit.get("content-type"), "text/html; charset=utf-8");
  assert.equal(implicit.get("location"), "/learn");
  const explicit = new Headers({ "content-type": "application/json" });
  defaultPageRedirectType(explicit, 307);
  assert.equal(explicit.get("content-type"), "application/json");
  const recovered = new Headers();
  defaultPageRedirectType(recovered, 307, "text/plain");
  assert.equal(recovered.get("content-type"), "text/plain");
  const permanent = new Headers();
  defaultPageRedirectType(permanent, 308);
  assert.equal(permanent.get("content-type"), null);
  const immutable = Response.redirect("https://example.invalid/learn", 307);
  assert.doesNotThrow(() => defaultPageRedirectType(immutable.headers, immutable.status));
  assert.equal(immutable.headers.get("location"), "https://example.invalid/learn");
});

// next.config's headers() on what the server answers without the server entry (a route another plugin registered with
// Nitro, a route rule, Nitro's error handler): every matching rule, once, on an answer nobody else decided them for.
test("answers the request pipeline never saw get next.config headers() once; a claimed answer, a continuation and an app without rules are left alone", async () => {
  const { claimRuleHeaders, continuePublicRequest, otherAnswersWithRuleHeaders, runNextPipeline } = await import("../stand-ins/next/request.ts");
  const rules = [
    { source: "/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }, { key: "Set-Cookie", value: "seen=1" }, { key: "x-own", value: "rule" }] },
    { source: "/:path*", has: [{ type: "header" as const, key: "x-tenant", value: "(?<tenant>[a-z]+)" }], headers: [{ key: "x-tenant-seen", value: ":tenant" }] },
    { source: "/:path*", missing: [{ type: "cookie" as const, key: "session" }], headers: [{ key: "x-anonymous", value: "yes" }] },
    // Its own source and key: a failed rule is logged once per source and key in the whole process.
    { source: "/unclaimed-who", has: [{ type: "cookie" as const, key: "who" }], headers: [{ key: "x-unclaimed-who", value: ":who" }] },
  ];
  const config = { headers: async () => rules };
  const seen = (response: Response) => [response.status, response.headers.get("x-frame-options"), response.headers.get("x-own"), response.headers.get("x-tenant-seen"), response.headers.get("x-anonymous"), response.headers.getSetCookie()];

  // No rules: the server's fetch itself, nothing wrapped.
  const plain = () => new Response("plain");
  assert.equal(otherAnswersWithRuleHeaders([], config, plain), plain);

  // A plugin's route: its status and body, the rules (a rule's value over its own, both cookies), has/missing decided
  // on the request.
  const plugin = otherAnswersWithRuleHeaders(rules, config, () => new Response("bad", { status: 400, headers: { "x-own": "handler", "set-cookie": "own=1" } }));
  const answered = await plugin(new Request("http://app.test/.well-known/plugin/v1/flow", { method: "POST", headers: { "x-tenant": "acme" } }));
  assert.deepEqual([...seen(answered), await answered.text()], [400, "DENY", "rule", "acme", "yes", ["own=1", "seen=1"], "bad"]);
  const signedIn = await plugin(new Request("http://app.test/x", { headers: { cookie: "session=1" } }));
  assert.deepEqual(seen(signedIn), [400, "DENY", "rule", null, null, ["own=1", "seen=1"]]);

  // A stream stays a stream: the answer comes back before its body is written.
  let release = () => {};
  const streaming = otherAnswersWithRuleHeaders(rules, config, () => new Response(new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(new TextEncoder().encode("first;"));
      await new Promise<void>((resolve) => { release = resolve; });
      controller.enqueue(new TextEncoder().encode("last"));
      controller.close();
    },
  })));
  const stream = await streaming(new Request("http://app.test/stream"));
  assert.equal(stream.headers.get("x-frame-options"), "DENY");
  const reader = stream.body!.getReader();
  assert.equal(new TextDecoder().decode((await reader.read()).value), "first;");
  release();
  assert.equal(new TextDecoder().decode((await reader.read()).value), "last");

  // Claimed by whoever answered (the static handler's wrapper): the very same response, nothing added.
  const file = new Response("file", { headers: { "x-frame-options": "DENY" } });
  const claimed = otherAnswersWithRuleHeaders(rules, config, async () => {
    await Promise.resolve();
    claimRuleHeaders();
    return file;
  });
  assert.equal(await claimed(new Request("http://app.test/logo.svg")), file);
  // The request pipeline claims it on entry and applies the rules itself: once.
  const page = otherAnswersWithRuleHeaders(rules, config, (request) => runNextPipeline(request, { config }, () => new Response("page")));
  assert.deepEqual(seen(await page(new Request("http://app.test/"))), [200, "DENY", "rule", null, "yes", ["seen=1"]]);
  // One request's claim isn't another's.
  assert.deepEqual(seen(await plugin(new Request("http://app.test/after"))).slice(0, 2), [400, "DENY"]);
  // A public file's request a pipeline run is already answering: that run's headers, none from here.
  const continued = otherAnswersWithRuleHeaders(rules, config, () => new Response("continued"));
  const inner = await continuePublicRequest(new Request("http://app.test/covered.txt"), (request) => continued(request));
  assert.deepEqual(seen(inner), [200, null, null, null, null, []]);

  // A matched rule's value the request fills with bytes no response can carry: a 500 no cache keeps, no rule's header.
  const errors: unknown[] = [];
  const consoleError = console.error;
  console.error = (...args: unknown[]) => { errors.push(args); };
  try {
    const failed = await plugin(new Request("http://app.test/unclaimed-who", { headers: { cookie: "who=%E6%9D%B1" } }));
    assert.deepEqual([failed.status, failed.headers.get("cache-control"), failed.headers.get("x-frame-options"), failed.headers.getSetCookie()], [500, "no-store", null, []]);
  } finally {
    console.error = consoleError;
  }
  assert.equal(errors.length, 1);
});

test("NextResponse reads combined Set-Cookie values when Fetch lacks getSetCookie", () => {
  const descriptor = Object.getOwnPropertyDescriptor(Headers.prototype, "getSetCookie")!;
  try {
    Object.defineProperty(Headers.prototype, "getSetCookie", { configurable: true, value: undefined });
    assert.equal(NextResponse.json({ ok: true }).status, 200);
    const response = NextResponse.json({}, { headers: {
      "set-cookie": "one=first; Expires=Wed, 21 Oct 2037 07:28:00 GMT; Path=/, two=second; HttpOnly",
    } });
    assert.equal(response.cookies.get("one")?.value, "first");
    assert.equal(response.cookies.get("two")?.value, "second");
    response.cookies.set("one", "later");
    assert.equal(response.headers.get("set-cookie"), "two=second; HttpOnly, one=later; Path=/");
  } finally {
    Object.defineProperty(Headers.prototype, "getSetCookie", descriptor);
  }
});

test("a rewritten page keeps its verified source nonce even when a direct visit would set another policy", async () => {
  const header = "content-security-policy";
  const policy = (name: string) => `script-src 'nonce-${name}'`;
  for (const mode of ["unmatched", "pass", "replace", "response-only", "config"] as const) {
    let actual: string | undefined;
    const response = await runNextPipeline(new Request("https://example.com/from"), {
      matcher: mode === "unmatched" ? "/from" : "/:path*",
      config: mode === "config" ? { headers: async () => [{ source: "/to", headers: [{ key: header, value: policy("config") }] }] } : {},
      proxy: request => {
        const source = request.nextUrl.pathname === "/from";
        if (!source && mode !== "replace" && mode !== "response-only") return NextResponse.next();
        const value = policy(source ? "source" : "target");
        const init = { request: { headers: new Headers({ [header]: value }) } };
        const result = source ? NextResponse.rewrite(new URL("/to", request.url), init) : NextResponse.next(mode === "replace" ? init : {});
        result.headers.set(header, value);
        return result;
      },
    }, (_request, _mount, { nonce }) => { actual = nonce; return new Response(); });
    assert.equal(response.headers.get(header), policy("source"));
    assert.equal(actual, "source", mode);
  }
});
// With a normal bind host Next 16.4.6 routes an internal rewrite in the same
// request. A direct visit to the destination still gets its own policy.
test("a rewrite retains source policy and cookies; direct requests cannot claim a prior proxy call", async () => {
  for (const basePath of ["", "/shop"]) {
    const calls: string[] = [];
    const origin = "https://example.com";
    const visit = async (path: string, method = "GET") => {
      calls.length = 0;
      const response = await runNextPipeline(new Request(`${origin}${basePath}${path}`, { method, headers: {
        "x-middleware-subrequest": "proxy:proxy:proxy:proxy:proxy", "x-already-ran": "1", cookie: "alreadyRan=true",
      } }), {
        config: { basePath, headers: async () => [{ source: "/b", headers: [{ key: "x-destination", value: "direct" }] }] },
        proxy(request) {
          const path = request.nextUrl.pathname;
          calls.push(path);
          const name = path === "/b" ? "destination" : "source";
          const policy = `script-src 'nonce-${name}'`;
          const init = { request: { headers: new Headers({ "content-security-policy": policy, "x-passed": name }) } };
          const result = path === "/b" && request.nextUrl.searchParams.has("redirect")
            ? NextResponse.redirect(new URL("/end", origin))
            : path === "/a" || path === "/self" ? NextResponse.rewrite(new URL(`${basePath}${path === "/a" ? "/b" : path}${request.nextUrl.search}`, origin), init)
            : NextResponse.next(init);
          result.headers.set("content-security-policy", policy);
          result.cookies.set(name, "present");
          return result;
        },
      }, (request, _mount, { nonce }) => Response.json([new URL(request.url).pathname, request.headers.get("x-passed"), nonce]));
      return response;
    };
    for (const method of ["GET", "POST"]) {
      const rewritten = await visit("/a?redirect", method);
      assert.deepEqual(calls, ["/a"]);
      assert.equal(rewritten.status, 200);
      assert.equal(rewritten.headers.get("x-destination"), null);
      assert.equal(rewritten.headers.get("content-security-policy"), "script-src 'nonce-source'");
      assert.deepEqual(rewritten.headers.getSetCookie().map(line => line.split(";")[0]), ["source=present"]);
      assert.deepEqual(await rewritten.json(), [`${basePath}/b`, "source", "source"]);
      const direct = await visit("/b?alreadyRan=1&redirect", method);
      assert.deepEqual(calls, ["/b"]);
      assert.equal(direct.status, 307);
      assert.equal(direct.headers.get("location"), "/end");
      assert.deepEqual(direct.headers.getSetCookie().map(line => line.split(";")[0]), ["destination=present"]);
      assert.deepEqual(await (await visit("/b", method)).json(), [`${basePath}/b`, "destination", "destination"]);
      assert.deepEqual(calls, ["/b"]);
    }
    for (const original of ["/%62", "/b/"]) {
      const response = await visit(original);
      if (response.status === 308) {
        assert.equal(response.headers.get("location"), `${basePath}/b`);
        await visit("/b");
      }
      assert.deepEqual(calls, ["/b"]);
    }
    assert.equal((await visit("/self")).status, 200);
    assert.deepEqual(calls, ["/self"]);
  }
});

test("stripping a public mount keeps the target guard; adding a language prefix does not redirect back", async () => {
  const origin = "https://example.com";
  const calls: string[] = [];
  const visit = (path: string) => runNextPipeline(new Request(origin + path, { headers: { accept: "text/html" } }), {
    config: {},
    proxy(request) {
      const path = request.nextUrl.pathname;
      calls.push(path);
      if (path === "/") return NextResponse.rewrite(new URL("/en", origin));
      if (path === "/en") return NextResponse.redirect(new URL("/", origin));
      if (path === "/read/news") return NextResponse.rewrite(new URL("/news", origin));
      if (path === "/news") return NextResponse.redirect(new URL("/choose", origin));
      return NextResponse.next();
    },
  }, request => new Response(request.headers.get("x-next-path-prefix") === "/en" ? "English home" : "other"));
  const home = await visit("/");
  assert.equal(home.status, 200);
  assert.equal(await home.text(), "English home");
  assert.deepEqual(calls, ["/"]);
  assert.equal((await visit("/en")).headers.get("location"), "/");
  for (const path of ["/read/news", "/read/news?print=1"]) {
    calls.length = 0;
    const mounted = await visit(path);
    assert.deepEqual(calls, ["/read/news", "/news"]);
    assert.equal(mounted.status, 307);
    assert.equal(mounted.headers.get("location"), "/choose");
  }
});

test("a mount guard can refuse but cannot replace a passing source policy or redirect back to the visitor", async () => {
  for (const basePath of ["", "/shop"]) {
    const prefix = `https://example.com${basePath}`;
    const visit = (mode: string) => runNextPipeline(new Request(`${prefix}/en/about?view=full`), {
      config: { basePath },
      proxy(request) {
        const source = request.nextUrl.pathname === "/en/about";
        const headers = new Headers(request.headers);
        headers.set("x-owner", source ? "source" : "guard");
        const policy = `script-src 'nonce-${source ? "source" : "guard"}'`;
        headers.set("content-security-policy", policy);
        const init = { request: { headers } };
        const result = source ? NextResponse.rewrite(`${prefix}/about?view=full`, init)
          : mode === "pass" ? NextResponse.next(init)
          : mode === "answer" ? new Response("denied", { status: 403 })
          : NextResponse.redirect(new URL(mode, prefix + "/"));
        result.headers.set("content-security-policy", policy);
        result.headers.set("x-owner", source ? "source" : "guard");
        result.headers.append("set-cookie", source ? "source=1" : "guard=1");
        return result;
      },
    }, (request, _mount, { nonce }) => Response.json([new URL(request.url).pathname, request.headers.get("x-owner"), nonce]));
    for (const mode of ["pass", "en/about?view=full", "%65n/about/?view=full"]) {
      const response = await visit(mode);
      assert.equal(response.status, 200, mode);
      assert.deepEqual(await response.json(), [`${basePath}/about`, "source", "source"]);
      assert.equal(response.headers.get("content-security-policy"), "script-src 'nonce-source'");
      assert.equal(response.headers.get("x-owner"), "source");
      assert.deepEqual(response.headers.getSetCookie(), ["source=1"]);
    }
    for (const mode of ["answer", "choose", "en/about?view=compact", "https://other.example/en/about?view=full"]) {
      const response = await visit(mode);
      assert.equal(response.status, mode === "answer" ? 403 : 307);
      assert.deepEqual(response.headers.getSetCookie(), ["source=1", "guard=1"]);
      assert.equal(response.headers.get("x-owner"), "guard");
    }
  }
});

for (const mode of ["self", "visitor", "login"]) {
  test(`a mount guard rewrite to ${mode} agrees for documents and page loads`, async () => {
    const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
    const { pageChecks } = await import("../stand-ins/next/request.ts");
    const router = testRouter({ __root__: "/", "/news/": "/news/" });
    const filename = "src/routes/news/index.tsx";
    const state = globalThis as { __nextToStartServerFunctionPages?: unknown };
    const previous = state.__nextToStartServerFunctionPages;
    state.__nextToStartServerFunctionPages = { routes: { [filename]: "/news/" }, actions: {} };
    const paths: string[] = [];
    const proxy = (request: InstanceType<typeof NextRequest>) => {
      const path = request.nextUrl.pathname;
      paths.push(path);
      const source = path === "/read/news";
      const name = source ? "source" : "guard";
      const policy = `script-src 'nonce-${name}'`;
      const headers = new Headers({ "x-owner": name, "content-security-policy": policy });
      const target = source ? "/news?view=1" : mode === "self" ? "/%6Eews/?view=1" : mode === "visitor" ? "/read/news?view=1" : "/login";
      const result = NextResponse.rewrite(new URL(target, request.url), { request: { headers } });
      result.headers.set("x-owner", name);
      result.headers.set("content-security-policy", policy);
      result.cookies.set(name, "yes");
      return result;
    };
    const pipeline = { config: {}, proxy };
    const hint = "/read/news?view=1";
    const rpc = "https://example.com/_serverFn/read";
    const login = mode === "login";
    const owner = login ? "guard" : "source";
    const cookies = (headers: Headers) => headers.getSetCookie().map(line => line.split(";")[0]);
    try {
      await runNextPipeline(new Request(rpc), pipeline, () => new Response("ok"));
      const load = await pageChecks(new Request(rpc, { headers: { [PAGE_LOCATION_HEADER]: hint } }), { filename, params: {}, router: router as never });
      assert.deepEqual(paths, ["/read/news", "/news"]);
      assert.equal(load.redirect, login ? `reload ${hint}` : null);
      assert.deepEqual(cookies(load.responseHeaders), login ? ["source=yes", "guard=yes"] : ["source=yes"]);
      if (!login) {
        assert.equal(load.headers.get("x-owner"), "source");
        assert.equal(load.responseHeaders.get("x-owner"), "source");
        assert.equal(load.responseHeaders.get("content-security-policy"), "script-src 'nonce-source'");
      }
      paths.length = 0;
      const response = await runNextPipeline(new Request(`https://example.com${hint}`), pipeline,
        (request, _mount, { nonce }) => Response.json([new URL(request.url).pathname, request.headers.get("x-owner"), nonce]));
      assert.deepEqual(paths, ["/read/news", "/news"]);
      assert.deepEqual(await response.json(), [login ? "/login" : "/news", owner, owner]);
      assert.equal(response.headers.get("x-owner"), owner);
      assert.equal(response.headers.get("content-security-policy"), `script-src 'nonce-${owner}'`);
      assert.deepEqual(cookies(response.headers), cookies(load.responseHeaders));
    } finally {
      state.__nextToStartServerFunctionPages = previous;
    }
  });
}

for (const source of ["proxy", "beforeFiles"]) {
  test(`${source} public-file continuations retain the destination page guard`, async () => {
    const { bindPublicAssets, pageChecks } = await import("../stand-ins/next/request.ts");
    const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
    const state = globalThis as { __nextToStartPublicAssets?: unknown; __nextToStartServerFunctionPages?: unknown };
    const assets = state.__nextToStartPublicAssets;
    const pages = state.__nextToStartServerFunctionPages;
    const filename = "src/routes/desk/index.tsx";
    const router = testRouter({ __root__: "/", "/desk/": "/desk/" });
    state.__nextToStartServerFunctionPages = { routes: { [filename]: "/desk/" }, actions: {} };
    const file = (path: string) => path === "/guide.txt";
    bindPublicAssets({ has: file, needsProxy: file, serve: async () => assert.fail("must not serve the file") });
    const calls: string[] = [];
    const pipeline = {
      config: { rewrites: async () => ({ beforeFiles: source === "beforeFiles" ? [{ source: "/guide", destination: "/guide.txt" }] : [] }) },
      proxy(request: InstanceType<typeof NextRequest>) {
        const path = request.nextUrl.pathname.replace(/\/$/, "");
        calls.push(path);
        if (path === "/guide" && source === "proxy") return NextResponse.rewrite(new URL("/guide.txt", request.url));
        if (file(path)) return NextResponse.rewrite(new URL("/desk", request.url));
        if (path === "/desk") return new Response("Denied", { status: 403 });
        return NextResponse.next();
      },
    };
    const headers = { "x-middleware-subrequest": "proxy", "x-guard-refusal": "1", cookie: "guardRefusal=true" };
    try {
      const rpc = "https://example.com/_serverFn/desk";
      await runNextPipeline(new Request(rpc), pipeline, () => new Response("registered"));
      const load = await pageChecks(new Request(rpc, { headers: { ...headers, [PAGE_LOCATION_HEADER]: "/guide" } }),
        { filename, params: {}, router: router as never });
      assert.match(load.redirect ?? "", /^reload \/desk\/?$/);
      assert.equal(calls.at(-1), "/desk");
      for (const start of ["/desk?guardRefusal=1", "/guide"]) {
        calls.length = 0;
        const answer = await runNextPipeline(new Request("https://example.com" + start, { headers }), pipeline,
          () => assert.fail("must not render a guarded page"));
        assert.equal(answer.status, 403);
        assert.deepEqual(calls, start === "/guide" ? ["/guide", "/guide.txt", "/desk"] : ["/desk"]);
      }
    } finally {
      state.__nextToStartPublicAssets = assets;
      state.__nextToStartServerFunctionPages = pages;
    }
  });
}

test("config rewrites changing only a dynamic parameter load the public document", async () => {
  const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
  const { pageChecks, serverFunctionCall } = await import("../stand-ins/next/request.ts");
  const state = globalThis as { __nextToStartServerFunctionPages?: unknown; __nextToStartPipeline?: unknown };
  const previous = [state.__nextToStartServerFunctionPages, state.__nextToStartPipeline];
  const filename = "src/routes/items/index.tsx";
  const router = testRouter({ "/items/$id/": "/items/$id/", "/catch/$": "/catch/$", "/(area)/group/$id/": "/group/$id/" });
  try {
    for (const basePath of ["", "/base"]) for (const [route, source, destination] of [
      ["/items/$id/", "/items/old", "/items/new"],
      ["/catch/$", "/catch/a/b", "/catch/c/d"],
      ["/(area)/group/$id/", "/group/old", "/group/new"],
    ] as const) {
      state.__nextToStartServerFunctionPages = { routes: { [filename]: route }, actions: {} };
      const href = `${basePath}${source}?typed=yes`;
      const pipeline = { config: { basePath, rewrites: () => [{ source, destination }] }, configPageRouter: async () => router as never };
      const request = new Request("https://example.test/_serverFn/load", { headers: { [PAGE_LOCATION_HEADER]: href } });
      await serverFunctionCall(request, pipeline, () => new Response());
      const result = await pageChecks(request, { filename, params: router.getMatchedRoutes(source)[1], router: router as never });
      assert.equal(result.redirect, `reload ${href}`);
      const response = await runNextPipeline(new Request(`https://example.test${href}`), pipeline, req => new Response(new URL(req.url).pathname));
      assert.equal(await response.text(), basePath + destination);
    }
  } finally {
    [state.__nextToStartServerFunctionPages, state.__nextToStartPipeline] = previous;
  }
});
