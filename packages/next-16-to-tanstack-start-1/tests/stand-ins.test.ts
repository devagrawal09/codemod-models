// The stand-in modules the model writes into an app, run as the app runs them.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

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
const { appRouteResponse, NextResponse, NextRequest } = await import("../stand-ins/next/server.ts");
const { basePathSlashLocation, runNextPipeline } = await import("../stand-ins/next/request.ts");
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
    const module = new URL("../stand-ins/runtime-env.ts", import.meta.url);
    const run = (env: NodeJS.ProcessEnv) => execFileSync(process.execPath, [
      "--input-type=module", "--eval",
      `await import(${JSON.stringify(module.href)}); console.log(process.env.NODE_ENV, process.env.DOTENV_RUNTIME_TEST, process.env.DOTENV_RUNTIME_LOCAL ?? "none");`,
    ], { cwd, env, encoding: "utf8" }).trim();
    assert.equal(run(env), "production production-file local");
    assert.equal(run({ ...env, NODE_ENV: "development" }), "development development-file local");
    assert.equal(run({ ...env, NODE_ENV: "test" }), "test test-file none");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

// PeaNUT generates its Auth.js secret only `if (process.env.NEXT_RUNTIME === "nodejs")`; on the built
// server that read undefined, so every auth call failed with MissingSecret.
test("the server-start plugin makes NEXT_RUNTIME nodejs, as Next.js's server code sees it, before app modules load", async () => {
  const { execFileSync } = await import("node:child_process");
  const plugin = new URL("../stand-ins/runtime-env.ts", import.meta.url).href;
  // What an app module loaded after the plugin reads, in a fresh process (no .env files in the cwd).
  const read = (env: Record<string, string>) =>
    execFileSync(process.execPath, ["--input-type=module", "-e", `await import(${JSON.stringify(plugin)}); console.log(process.env.NEXT_RUNTIME === "nodejs" ? "nodejs" : String(process.env.NEXT_RUNTIME))`], {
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

test("a proxy rewrite passes only its selected request headers and hides the internal metadata", async () => {
  const original = new Request("https://example.com/start", {
    headers: { "x-original": "old", "x-unselected": "leave out" },
  });
  const forwarded = new Headers({ "x-selected": "kept" });
  const rewritten = NextResponse.rewrite("https://example.com/target", { request: { headers: forwarded } });
  assert.equal(rewritten.headers.get("x-middleware-override-headers"), "x-selected");
  const response = await runNextPipeline(original, { config: {}, proxy: () => rewritten }, (request) => {
    assert.equal(new URL(request.url).pathname, "/target");
    assert.deepEqual([...request.headers], [["x-selected", "kept"]]);
    return new Response("ok");
  });
  assert.equal(response.headers.get("x-middleware-override-headers"), null);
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
  const proxy = (request: InstanceType<typeof NextRequest>) => {
    const url = request.nextUrl.clone();
    url.pathname = `/en${url.pathname}`;
    return NextResponse.rewrite(url);
  };
  const response = await runNextPipeline(new Request("https://example.com/", { headers: { accept: "text/html" } }), { config: {}, proxy }, (request) => {
    routed = request;
    return new Response("ok");
  });
  assert.equal(new URL(routed!.url).pathname, "/");
  assert.equal(routed!.headers.get("x-next-path-prefix"), "/en");
  assert.deepEqual(response.headers.getSetCookie(), ["__next_path_prefix=%2Fen; Path=/; SameSite=Lax"]);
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

test("headers() and cookies() can be read without await, as libraries written for Next.js 14 do", async () => {
  const { syncable } = await import("../stand-ins/next/syncable.ts");
  const headers = syncable(new Headers({ "x-id": "1" }));
  assert.equal(headers.get("x-id"), "1");
  assert.equal(new Request("https://example.com", { headers }).headers.get("x-id"), "1");
  assert.equal((await headers).get("x-id"), "1");
});

test("next/headers cookies().set accepts both a cookie object and positional arguments", async () => {
  const server = `data:text/javascript,${encodeURIComponent(`
    export const calls = [];
    export const setCookie = (...args) => calls.push(args);
    export const getCookies = () => ({});
    export const getRequestHeaders = () => ({});
    export const deleteCookie = () => {};
  `)}`;
  const guard = "data:text/javascript,export const createServerOnlyFn = fn => fn;";
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL?.endsWith("/stand-ins/next/headers.ts")) {
        if (specifier === "@tanstack/react-start/server") return { url: server, shortCircuit: true };
        if (specifier === "@tanstack/react-start") return { url: guard, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
  try {
    const { cookies } = await import("../stand-ins/next/headers.ts");
    const { calls } = await import(server);
    const store = await cookies();
    store.set({ name: "choice", value: "yes", path: "/", httpOnly: true });
    store.set("another", "no", { maxAge: 10 });
    assert.deepEqual(calls, [
      ["choice", "yes", { path: "/", httpOnly: true }],
      ["another", "no", { maxAge: 10 }],
    ]);
  } finally {
    hook.deregister();
  }
});

test("a folder's opengraph-image wins over the image its metadata names", () => {
  const { meta } = metadataToHead({ openGraph: { images: "/old.png" } }, undefined, { openGraph: "/opengraph-image" });
  assert.deepEqual(meta.filter((m) => m.property === "og:image"), [{ property: "og:image", content: "/opengraph-image" }]);
});

test("a folder's icon becomes an icon link beside the metadata's apple icon", () => {
  const { links } = metadataToHead({ icons: { apple: "/apple.png" } }, undefined, { icon: "/icon" });
  assert.deepEqual(links, [
    { rel: "icon", href: "/icon" },
    { rel: "apple-touch-icon", href: "/apple.png" },
  ]);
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

test("an external a package requires that can't load here stays a lazy require that throws at the call, as under Next.js", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { unloadableRequireExternals, unloadableModule } = await import("../stand-ins/server-externals.ts");
  // ssh2 and cpu-features as codemod-app installs them with install scripts skipped: the addon was never built.
  const app = mkdtempSync(join(tmpdir(), "server-externals-"));
  const dep = (name: string, main: string) => {
    mkdirSync(join(app, "node_modules", name), { recursive: true });
    writeFileSync(join(app, "node_modules", name, "package.json"), JSON.stringify({ name, main: "index.js" }));
    writeFileSync(join(app, "node_modules", name, "index.js"), main);
  };
  dep("cpu-features", `module.exports = require("./build/Release/cpufeatures.node");`);
  dep("loads", `module.exports = 1;`);
  const importer = join(app, "node_modules", "ssh2", "constants.js");
  const plugin = unloadableRequireExternals();
  const handler = (plugin.resolveId as { handler: Function }).handler;
  // Nitro answers a required external with its facade, which imports it at the top of the chunk.
  const warnings: string[] = [];
  const context = { resolve: async (id: string) => ({ id: `\0nitro-require-external:${id}`, external: false }), warn: (message: string) => warnings.push(message) };
  const resolve = (id: string, kind = "require-call") => handler.call(context, id, importer, { kind });
  const broken = await resolve("cpu-features");
  assert.match(String(broken), /^\0next-to-start:unloadable-external:/);
  // The build says what it baked in, once per package, since ssh2's try/catch would hide it.
  await resolve("cpu-features");
  assert.equal(warnings.length, 1);
  assert.match(warnings[0]!, /^cpu-features \(required by .*ssh2.*\) failed to load on this machine .*this build's server throws when it's required/);
  assert.equal(await resolve("loads"), null);
  assert.equal(await resolve("cpu-features", "import-statement"), null);
  // The module the facade loads throws only when required: ssh2's try/catch sees it.
  const code = (plugin.load as (id: string) => string)(String(broken));
  assert.equal(code, unloadableModule({ id: "cpu-features", why: JSON.parse(String(broken).slice("\0next-to-start:unloadable-external:".length)).why }));
  const required = () => new Function("module", code)({ exports: {} });
  let cpuInfo: unknown = "unset";
  try {
    cpuInfo = required();
  } catch (error) {
    assert.equal((error as { code?: string }).code, "MODULE_NOT_FOUND");
    cpuInfo = undefined;
  }
  assert.equal(cpuInfo, undefined);
});

test("in vite dev's dependency optimizer, a require() of a file that isn't there throws when it runs instead of failing the optimizer", async () => {
  const { unresolvedRequiresInDeps } = await import("../stand-ins/server-externals.ts");
  const plugin = unresolvedRequiresInDeps();
  const importer = "/app/node_modules/cpu-features/lib/index.js";
  const context = { resolve: async (id: string) => (id === "./present" ? { id: "/app/node_modules/x/present.js" } : null) };
  const missing = await plugin.resolveId.call(context, "../build/Release/cpufeatures.node", importer, { kind: "require-call" });
  assert.match(String(missing), /^\0next-to-start:unresolved-require:/);
  assert.equal(await plugin.resolveId.call(context, "./present", importer, { kind: "require-call" }), null);
  assert.equal(await plugin.resolveId.call(context, "./absent", importer, { kind: "import-statement" }), null);
  const code = plugin.load(String(missing))!;
  assert.throws(() => new Function("module", code)({ exports: {} }), (error: { code?: string }) => error.code === "MODULE_NOT_FOUND");
});

test("next/image's getImageProps gives the <img> attributes <Image> renders, with no srcSet since there's no optimizer", async () => {
  // codemod-app's apps/website builds <picture> sources from getImageProps().props.
  const ts = (await import("typescript")).default;
  const { mkdtempSync, writeFileSync, readFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const source = readFileSync(new URL("../stand-ins/next/image.tsx", import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, jsxFactory: "__h" } }).outputText;
  const file = join(mkdtempSync(join(tmpdir(), "image-")), "image.mjs");
  writeFileSync(file, `const __h = () => null;\n${js}`);
  const { getImageProps } = await import(file);
  const { props } = getImageProps({ src: "/light.png", alt: "Feature", width: 900, height: 780, sizes: "50vw", quality: 80, loading: "lazy", className: "rounded", decoding: "async" });
  assert.deepEqual(props, { decoding: "async", fetchPriority: undefined, alt: "Feature", sizes: "50vw", className: "rounded", src: "/light.png", width: 900, height: 780, loading: "lazy", style: {} });
  assert.equal(props.srcSet, undefined);
  assert.deepEqual(getImageProps({ src: { src: "/a.png", width: 10, height: 20 }, alt: "", priority: true }).props, { decoding: "async", fetchPriority: "high", alt: "", src: "/a.png", width: 10, height: 20, loading: "eager", style: {} });
});

/** Runs `code` as an ES module in a child Node, waits for it to print, sends SIGTERM; its exit code and how long it took. */
async function sigterm(code: string): Promise<{ code: number | null; ms: number }> {
  const { spawn } = await import("node:child_process");
  const child = spawn(process.execPath, ["--input-type=module", "-e", code], { stdio: ["ignore", "pipe", "inherit"] });
  await new Promise<void>((resolve) => child.stdout!.once("data", () => resolve()));
  const started = Date.now();
  child.kill("SIGTERM");
  const exit = await new Promise<number | null>((resolve) => child.once("exit", (c) => resolve(c)));
  return { code: exit, ms: Date.now() - started };
}

const exitPlugin = new URL("../stand-ins/exit-on-signal.ts", import.meta.url).pathname;

test("the server exits on SIGTERM once its HTTP server has closed, as next start does, though a reconnect loop keeps running", async () => {
  // Nitro's Node server as srvx runs it: an HTTP server that closes on SIGTERM and doesn't exit;
  // plus what kept codemod-app's server alive, a client retrying a connection on a timer.
  const result = await sigterm(`
    import { createServer } from "node:http";
    import { exitOnSignal } from ${JSON.stringify(exitPlugin)};
    exitOnSignal({ gracefulSeconds: 30 });
    const server = createServer((_, res) => res.end("ok")).listen(0, "127.0.0.1", () => console.log("listening"));
    process.on("SIGTERM", () => server.close());
    setInterval(() => {}, 200);
  `);
  assert.equal(result.code, 143);
  assert.ok(result.ms < 3000, `exited after ${result.ms}ms`);
});

test("a server that never closes still exits after the graceful timeout", async () => {
  const result = await sigterm(`
    import { createServer } from "node:http";
    import { exitOnSignal } from ${JSON.stringify(exitPlugin)};
    exitOnSignal({ gracefulSeconds: 0 });
    createServer((_, res) => res.end("ok")).listen(0, "127.0.0.1", () => console.log("listening"));
  `);
  assert.equal(result.code, 143);
  assert.ok(result.ms < 3000, `exited after ${result.ms}ms`);
});
