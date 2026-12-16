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

test("server function calls: a route's function gets the checks for its own URL, an action only for a page that includes it, and the browser's page location is only a return value", async () => {
  // Reviews of 8a820159 and 7b942ddb: the location the browser sends chose the rules, the URL proxy.ts
  // saw and what headers() reported. Now it never does; it only fills a login redirect's return value.
  const { PAGE_LOCATION_HEADER } = await import("../stand-ins/next/page-headers.ts");
  const { pageChecks, withPageHeaders, nextPathMatches } = await import("../stand-ins/next/request.ts");
  const proxy = (request: InstanceType<typeof NextRequest>) => {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/admin") && !request.cookies.get("role")) return NextResponse.redirect(new URL(`/login?redirect=${encodeURIComponent(url.pathname + url.search)}`, request.url));
    if (url.pathname === "/forbidden") return new Response("no", { status: 403 });
    const headers = new Headers(request.headers);
    headers.set("x-pathname", url.pathname + url.search);
    const response = NextResponse.next({ request: { headers } });
    response.cookies.set("visited", "1");
    return response;
  };
  const config = { redirects: async () => [{ source: "/old", destination: "/new", permanent: false }] };
  const rpc = "http://app.test/_serverFn/abc?payload=1";
  const handed: Request[] = [];
  const install = (withProxy: boolean) =>
    runNextPipeline(new Request(rpc, { headers: { [PAGE_LOCATION_HEADER]: "/admin" } }), { config, ...(withProxy ? { proxy: proxy as never } : {}) }, (request) => {
      handed.push(request);
      return new Response("fn");
    });
  await install(true);
  assert.equal(handed[0]!.url, rpc, "the call goes to Start as it came");
  const pages = { "app/shared-actions.ts": ["/admin", "/public"], "app/blog/actions.ts": ["/blog/[slug]"] };
  const check = (hint: string | null, filename: string, params: Record<string, string> = {}) =>
    pageChecks(new Request(rpc, { headers: { ...(hint === null ? {} : { [PAGE_LOCATION_HEADER]: hint }), cookie: "session=s" } }), { filename, params, pages });
  const pathname = async (...args: Parameters<typeof check>) => (await check(...args)).headers.get("x-pathname");

  // The protected layout guard, from a client navigation to /settings?tab=general: proxy.ts and headers()
  // see the layout's own URL; the guard's /login?redirect=/ gets the page back as its return value.
  const layout = "src/routes/_protected/route.tsx";
  const settings = await check("/settings?tab=general", layout);
  assert.equal(settings.headers.get("x-pathname"), "/");
  assert.equal(settings.headers.get(PAGE_LOCATION_HEADER), null);
  assert.match(settings.responseHeaders.get("set-cookie") ?? "", /visited=1/);
  assert.equal(settings.returnTo("/login?redirect=/"), "/login?redirect=%2Fsettings%3Ftab%3Dgeneral");
  assert.equal(settings.returnTo("/login?next=/elsewhere"), "/login?next=/elsewhere");
  assert.equal(settings.returnTo("https://evil.example/login?redirect=/"), "https://evil.example/login?redirect=/");
  // The admin page's loader: whatever the location says, proxy.ts runs for /admin/users.
  const admin = "src/routes/_protected/admin/users/index.tsx";
  for (const hint of [null, "/settings", "/public", "/admin/other"])
    assert.equal((await check(hint, admin)).redirect, "307 /login?redirect=%2Fadmin%2Fusers", String(hint));
  assert.equal((await check("/admin/users?x=1", admin)).redirect, "307 /login?redirect=%2Fadmin%2Fusers%3Fx%3D1");
  // A page's URL comes from the call's params, never from the location.
  const org = "src/routes/_protected/organizations/$orgSlug/settings/index.tsx";
  assert.equal(await pathname("/organizations/mine/settings?tab=1", org, { orgSlug: "theirs" }), "/organizations/theirs/settings");
  // Not a local path of this origin: no return value either.
  const insights = "src/routes/(shared)/insights/index.tsx";
  for (const hint of ["//evil.example/insights", "/\\evil.example", "http://user:pw@app.test/insights", "https://evil.example/insights", "/%2F%2Fevil.example", "/%5Cevil.example", "/ins\tights", "/%E0%A4%A"]) {
    const checks = await check(hint, insights);
    assert.equal(checks.headers.get("x-pathname"), "/insights", hint);
    assert.equal(checks.returnTo("/login?redirect=/insights"), "/login?redirect=/insights", hint);
  }
  assert.equal((await check("/old", "src/routes/old/index.tsx")).redirect, "307 /new");
  assert.equal((await check("/anything", "src/routes/forbidden/index.tsx")).redirect, "reload /forbidden");

  // An action module runs only for a page that includes it, with that page's rules, as Next.js does.
  assert.equal(await pathname("/public?x=1", "app/shared-actions.ts"), "/public?x=1");
  assert.equal((await check("/admin", "app/shared-actions.ts")).redirect, "307 /login?redirect=%2Fadmin");
  for (const hint of [null, "/self", "/", "//evil.example/public"])
    await assert.rejects(check(hint, "app/shared-actions.ts"), /Server action not found/, String(hint));
  assert.equal(await pathname("/blog/hello", "app/blog/actions.ts"), "/blog/hello");
  await assert.rejects(check("/blog", "app/blog/actions.ts"), /Server action not found/);
  // A server function no page includes runs proxy.ts for its own URL.
  assert.equal(await pathname("/public", "app/other.ts"), "/_serverFn/abc?payload=1");

  // Without proxy.ts, headers() still never sees the location.
  await install(false);
  assert.equal((await check("/settings", layout)).headers.get(PAGE_LOCATION_HEADER), null);
  const store = () => (globalThis as { __nextToStartPageHeaders?: { getStore(): Headers | undefined } }).__nextToStartPageHeaders?.getStore();
  assert.equal(withPageHeaders(settings.headers, () => store()?.get("x-pathname")), "/");
  assert.ok(nextPathMatches("/docs/[...slug]", ["docs", "a", "b"]) && !nextPathMatches("/docs/[...slug]", ["docs"]) && nextPathMatches("/x/[[...o]]", ["x"]) && nextPathMatches("/", []));
});

test("a required external stays a require() that runs when the code does, and nothing runs it at build time", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { lazyRequireExternals } = await import("../stand-ins/server-externals.ts");
  // codemod-app: ssh2 requires cpu-features inside try/catch; Nitro hoists that require to a static import,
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
  // Review of c8cc861f: an npm alias was copied under the package's own name (MODULE_NOT_FOUND from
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

const exitPlugin = new URL("../stand-ins/exit-on-signal.ts", import.meta.url).pathname;

/**
 * Nitro's Node server as it runs in .output: srvx closes the HTTP server on the signal (in-flight
 * requests finish first), then Nitro calls the `close` hooks; plus what kept codemod-app's server alive,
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
