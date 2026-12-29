import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { createMemoryHistory, createRootRoute, createRouter, redirect, RouterContextProvider } from "@tanstack/react-router";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { flightErrorDigest } from "../stand-ins/flight-control.ts";

// Load the same JSX boundary the router mounts around the decoded layout.
registerHooks({
  load(url, context, next) {
    if (!url.endsWith("/client-navigation.tsx")) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX },
    });
    return { source: outputText, format: "module", shortCircuit: true };
  },
  resolve(specifier, context, next) {
    if (context.parentURL?.includes("/stand-ins/") && specifier.startsWith(".") && !/\.tsx?$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

test("a layout redirect encoded in Flight renders neither the error boundary nor the guarded page", async () => {
  const { NavigationError } = await import("../stand-ins/client-navigation.tsx");
  const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory() });
  const render = (error: Error) => renderToStaticMarkup(createElement(RouterContextProvider, { router },
    createElement(NavigationError, { error, fallback: "Error screen" })));
  const digest = flightErrorDigest(redirect({ href: "/login?from=account" }));
  assert.equal(render(Object.assign(new Error(), { digest })), "");
  assert.equal(render(new Error()), "Error screen");
});

test("only generated page destinations commit to client history", async () => {
  const { setPathPrefixRouter } = await import("../stand-ins/path-prefix.ts");
  const seen: unknown[] = [];
  const router = {
    options: {}, isServer: false, origin: "https://example.test",
    routesById: {
      page: { options: { staticData: { nextToStartPage: true } } },
      splat: { options: { staticData: { nextToStartPage: "splat" } } },
      handler: { options: {} },
    },
    getMatchedRoutes(path: string) {
      if (path === "/page") return [[], {}, { id: "page" }];
      if (path === "/api") return [[], {}, { id: "handler" }];
      if (path.startsWith("/docs")) return [[], { _splat: path.slice(6) }, { id: "splat" }];
      return [[], { "**": path }, { id: "page" }];
    },
    parseLocation({ href }: { href: string }) { return { pathname: new URL(href, "https://example.test").pathname.slice(6) }; },
    commitLocation(next: object) { seen.push(next); },
    buildLocation(next: object) { return next; },
    async preloadRoute(next: object) { seen.push(next); },
  };
  setPathPrefixRouter(router, () => undefined);
  for (const path of ["/api", "/redirect", "/asset.txt", "/docs", "/docs/one", "/page"]) {
    const next = { pathname: path, publicHref: `/mount${path}?x=1#here`, replace: true, external: false };
    await router.preloadRoute(next);
    assert.deepEqual(seen.pop(), path === "/page" || path === "/docs/one" ? next : undefined);
    router.commitLocation(next);
    assert.deepEqual(seen.pop(), { ...next, external: !(path === "/page" || path === "/docs/one") });
  }
});

test("a layout helper can stop the loader even when Flight returns a stream before calling the layout", async () => {
  const { createCompositeComponentWithGuard } = await import("../stand-ins/route-work.ts");
  const { notFound } = await import("@tanstack/react-router");
  const stream = {};
  const create = async (render: (props: { children: string }) => Promise<unknown>) => {
    setImmediate(() => { void render({ children: "slot" }); });
    return stream;
  };
  for (const signal of [redirect({ href: "/login" }), notFound()]) {
    await assert.rejects(createCompositeComponentWithGuard(async () => { throw signal; }, create),
      (error: unknown) => error === signal);
  }
  let calls = 0;
  assert.equal(await createCompositeComponentWithGuard(({ children }: { children: string }) => {
    calls++;
    return children;
  }, create), stream);
  assert.equal(calls, 1);
});

test("a rewritten document identifies its exact page for hydration, not its query or unrelated endpoints", async () => {
  const { runNextPipeline } = await import("../stand-ins/next/request.ts");
  const router = {
    routesById: { target: { fullPath: "/target", options: { staticData: { nextToStartPage: true } } } },
    getMatchedRoutes(path: string) { return [[], {}, { id: path.slice(1) }]; },
    buildLocation({ to }: { to: string }) { return { pathname: to }; },
  };
  const ask = (destination: string, accept = "text/html", basePath = "") => runNextPipeline(
    new Request(`https://example.test${basePath}/alias`, { headers: { accept } }), {
      config: { basePath, rewrites: () => [{ source: "/alias", destination }] },
      configPageRouter: async () => router as never,
    }, (_request, _mount, { rewrittenPage }) => Response.json(rewrittenPage ?? null)).then(response => response.json());
  assert.equal(await ask("/target?type=alias"), "/target");
  assert.equal(await ask("/target", "application/json"), null);
  assert.equal(await ask("/api"), null);
  assert.equal(await ask("/target", "text/html", "/mount"), "/mount/target");
});

test("a page rewrite never exports a private query, even for a page with loader dependencies", async () => {
  const { setPathPrefixRouter } = await import("../stand-ins/path-prefix.ts");
  const options = {} as { dehydrate(): Record<string, unknown> };
  const match = { loaderDeps: {} };
  const router = { options, isServer: true, state: { matches: [match], location: { searchStr: "?entry=alias" } } };
  setPathPrefixRouter(router, () => ({ nextToStartRewrittenPage: "/target" }));
  assert.equal(options.dehydrate().nextToStartPageSearch, undefined);
  match.loaderDeps = { search: { entry: "alias" } };
  assert.deepEqual(options.dehydrate(), { nextToStartRewrittenPage: "/target" });
});

test("an action redirect reloads through the router at the mount, ignoring a preloaded page", async () => {
  const { serverAction, setActionRouter } = await import("../stand-ins/actions.ts");
  const seen: unknown[] = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { assign: (url: string) => seen.push(url) } } });
  try {
    const { pageRedirect } = await import("../stand-ins/next-page-request.ts");
    for (const basepath of ["mount", "/mount", "/"]) {
      const base = basepath === "/" ? "" : "/mount";
      setActionRouter({ basepath, navigate: async (options: unknown) => { seen.push(options); } } as never);
      for (const [signal, target] of [
        [redirect({ href: "/login?via=action#part" }), `${base}/login?via=action#part`],
        [redirect({ href: "/mount" }), `${base}/mount`],
        [pageRedirect(`307 ${base}/login?via=proxy#part`), `${base}/login?via=proxy#part`],
        [pageRedirect(`308 ${base}/login?via=config#part`), `${base}/login?via=config#part`],
      ] as const) {
        const jump = serverAction(async () => { throw signal; }, 0);
        void jump();
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(seen.pop(), { href: target, reloadDocument: true });
      }
    }
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("the report names the document redirect fragment difference at the configured rule source", async () => {
  const { outputOf } = await import("./harness.ts");
  const { flagged } = await outputOf({
    "next.config.ts": `export default {
      async redirects() { return [{ source: "/old", destination: "/new", permanent: false }] },
    }`,
  });
  const notes = flagged.filter(flag => flag.why.includes("#fragment"));
  assert.deepEqual(notes.map(flag => [flag.file, flag.line]), [["next.config.ts", 2]]);
  assert.match(notes[0]!.why, /document.*Next.js.*drop/);
});

test("hydration keeps a rewritten history entry verbatim, but the next visit loads the public address", async () => {
  const { setPathPrefixRouter } = await import("../stand-ins/path-prefix.ts");
  const { parseSearch, stringifySearch } = await import("../stand-ins/search.ts");
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  try {
    for (const base of ["", "/mount"]) for (const suffix of ["?flag", "?a=1&a=2", "?q=a+b", "?q=a%20b", "?q=%C3%BC", "?empty=", "#part", "/"]) {
      const href = `${base}/alias${suffix}`;
      const location = new URL(href, "https://example.test");
      Object.defineProperty(globalThis, "window", { configurable: true, value: { location } });
      const router = createRouter({ routeTree: createRootRoute(), basepath: base || "/", isServer: false,
        origin: location.origin, history: createMemoryHistory({ initialEntries: [href] }), parseSearch, stringifySearch });
      const seen: string[] = [];
      router.commitLocation = async next => { seen.push(`${next.external}:${next.publicHref}`); };
      setPathPrefixRouter(router, () => undefined);
      await router.options.hydrate!({ nextToStartRewrittenPage: `${base}/desk` });
      assert.equal(router.latestLocation.publicHref, href);
      const next = router.buildLocation({ to: router.latestLocation.pathname, search: true, params: true, hash: true, state: true });
      await router.commitLocation({ ...next, replace: true, ignoreBlocker: true });
      assert.deepEqual(seen, []);
      await router.commitLocation(router.buildLocation({ href: "/alias?again=1#part" }));
      await router.commitLocation(router.buildLocation({ to: "/desk" }));
      assert.deepEqual(seen, [`true:${base}/alias?again=1#part`, `true:${base}/desk`]);
    }
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("config rewrites match inside the mount and put only internal destinations under it", async () => {
  const { runNextPipeline } = await import("../stand-ins/next/request.ts");
  const rule = { source: "/alias/:id", destination: "/item/:id", has: [{ type: "query" as const, key: "ok" }], missing: [{ type: "query" as const, key: "skip" }] };
  for (const basePath of ["", "/base"]) for (const rules of [[rule], { beforeFiles: [rule] }, { afterFiles: [rule] }]) {
    for (const query of ["?ok=1", "?ok=1&skip=1", ""]) {
      const path = `${basePath}/alias/blue`;
      const response = await runNextPipeline(new Request(`https://example.test${path}${query}`), {
        config: { basePath, rewrites: () => rules },
      }, request => new Response(new URL(request.url).pathname));
      assert.equal(await response.text(), query === "?ok=1" ? `${basePath}/item/blue` : path);
    }
  }
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async input => new Response((input as Request).url);
    for (const source of ["/alias", "/base/alias"]) {
      const rule = { source, destination: "https://external.test/other", ...(source === "/alias" ? {} : { basePath: false as const }) };
      const response = await runNextPipeline(new Request("https://example.test/base/alias"), {
        config: { basePath: "/base", rewrites: () => [rule] },
      }, () => new Response("miss"));
      assert.equal(await response.text(), rule.destination);
    }
  } finally {
    globalThis.fetch = original;
  }
});

test("only a verified page gets a query-only rewrite, and never as a path alias", async () => {
  const { runNextPipeline } = await import("../stand-ins/next/request.ts");
  const router = {
    routesById: { page: { fullPath: "/page", options: { staticData: { nextToStartPage: true } } } },
    getMatchedRoutes(path: string) { return [[], {}, { id: path.slice(1) }]; },
    buildLocation({ to }: { to: string }) { return { pathname: to }; },
  };
  for (const phase of ["beforeFiles", "afterFiles", "plain"]) {
    for (const path of ["/page", "/handler"]) {
      const rules = [{ source: path, destination: `${path}?tenant=added` }];
      const response = await runNextPipeline(new Request(`https://example.test${path}?typed=yes`, { headers: { accept: "text/html" } }), {
        config: { rewrites: () => phase === "plain" ? rules : { [phase]: rules } },
        configPageRouter: async () => router as never,
      }, (request, _mount, { rewrittenPage: alias, verifiedSearch: search }) => Response.json([new URL(request.url).search, alias, search]));
      const applies = phase === "beforeFiles" || path !== "/page";
      const expected = applies ? "?typed=yes&tenant=added" : "?typed=yes";
      assert.deepEqual(await response.json(), [expected, null, applies && path === "/page" ? expected : null]);
    }
  }
});

test("only the matching leaf loader gets rewritten search on a soft visit", async () => {
  const { pageChecks, serverFunctionCall } = await import("../stand-ins/next/request.ts");
  const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
  const state = globalThis as { __nextToStartServerFunctionPages?: unknown; __nextToStartPipeline?: unknown };
  const pages = state.__nextToStartServerFunctionPages;
  const pipeline = state.__nextToStartPipeline;
  const filename = "src/routes/page/index.tsx";
  const root = "src/routes/__root.tsx";
  const router = {
    routesById: { __root__: { fullPath: "/", children: [] }, page: { fullPath: "/page", options: { staticData: { nextToStartPage: true } } } },
    getMatchedRoutes() { return [[{ id: "__root__" }, { id: "page" }], {}, { id: "page" }]; },
    buildLocation({ to }: { to: string }) { return { pathname: to }; },
  };
  try {
    state.__nextToStartServerFunctionPages = { routes: { [filename]: "page", [root]: "__root__" }, actions: {} };
    const request = new Request("https://example.test/base/_serverFn/load", { headers: { [PAGE_LOCATION_HEADER]: "/base/page?typed=yes" } });
    for (const phase of ["beforeFiles", "afterFiles"]) {
      const rules = [{ source: "/page", destination: "/page?tenant=added" }];
      await serverFunctionCall(request, { config: { basePath: "/base", rewrites: () => ({ [phase]: rules }) } }, () => new Response());
      const check = (filename: string) => pageChecks(request, { filename, params: {}, router: router as never });
      assert.equal((await check(filename)).pageSearch, phase === "beforeFiles" ? "?typed=yes&tenant=added" : undefined);
      assert.equal((await check(root)).pageSearch, undefined);
    }
  } finally {
    state.__nextToStartServerFunctionPages = pages;
    state.__nextToStartPipeline = pipeline;
  }
});

test("static pages and handlers precede afterFiles, dynamic routes follow it, including on clicks", async () => {
  const { runNextPipeline, serverFunctionCall, pageChecks } = await import("../stand-ins/next/request.ts");
  const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
  const state = globalThis as { __nextToStartServerFunctionPages?: unknown; __nextToStartPipeline?: unknown };
  const previous = [state.__nextToStartServerFunctionPages, state.__nextToStartPipeline];
  const filename = "src/routes/source/index.tsx";
  const paths = { "/": "/", "/old": "/old", "/(area)/grouped": "/grouped", "/api": "/api", "/$slug": "/blue", "/new": "/new" };
  const router = {
    routesById: Object.fromEntries(Object.entries(paths).map(([id, path]) => [id, {
      fullPath: id === "/$slug" ? id : path, options: id === "/api" ? { server: { handlers: {} } } : { staticData: { nextToStartPage: true } },
    }])),
    getMatchedRoutes(path: string) {
      const id = Object.keys(paths).find(key => paths[key as keyof typeof paths] === path);
      return [[{ id }], id === "/$slug" ? { slug: "blue" } : {}, { id }];
    },
    buildLocation({ to }: { to: string }) { return { pathname: to === "/$slug" ? "/blue" : to }; },
  };
  try {
    for (const basePath of ["", "/base"]) for (const phase of ["plain", "beforeFiles", "afterFiles"]) {
      for (const [id, path] of Object.entries(paths)) {
        if (id === "/new") continue;
        const rules = [{ source: path, destination: "/new" }];
        const pipeline = { config: { basePath, rewrites: () => phase === "plain" ? rules : { [phase]: rules } }, configPageRouter: async () => router as never };
        const href = basePath && path === "/" ? basePath : basePath + path;
        const rewrite = phase === "beforeFiles" || id === "/$slug";
        const response = await runNextPipeline(new Request(`https://example.test${href}`), pipeline, request => new Response(new URL(request.url).pathname));
        assert.equal(await response.text(), basePath + (rewrite ? "/new" : path));
        // The client tree omits API handlers: a sibling dynamic page can match their URLs.
        state.__nextToStartServerFunctionPages = { routes: { [filename]: id === "/api" ? "/$slug" : id }, actions: {} };
        const request = new Request("https://example.test/_serverFn/load", { headers: { [PAGE_LOCATION_HEADER]: href } });
        await serverFunctionCall(request, pipeline, () => new Response());
        const result = await pageChecks(request, { filename, params: { slug: path.slice(1) }, router: router as never });
        assert.equal(result.redirect, rewrite || id === "/api" ? `reload ${href}` : null);
      }
    }
  } finally {
    [state.__nextToStartServerFunctionPages, state.__nextToStartPipeline] = previous;
  }
});

test("the router's internal slash on the mounted index is not a rewrite", async () => {
  const { runNextPipeline } = await import("../stand-ins/next/request.ts");
  const router = {
    routesById: { index: { fullPath: "/", options: { staticData: { nextToStartPage: true } } } },
    getMatchedRoutes() { return [[], {}, { id: "index" }]; },
    buildLocation() { return { pathname: "/" }; },
  };
  const response = await runNextPipeline(new Request("https://example.test/base", { headers: { accept: "text/html" } }), {
    config: { basePath: "/base" }, configPageRouter: async () => router as never,
  }, (request, _mount, { rewrittenPage }) => Response.json([new URL(request.url).pathname, rewrittenPage]));
  assert.deepEqual(await response.json(), ["/base/", null]);
});
