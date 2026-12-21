// Nitro's public files are normally served before Start's server entry. Put
// assets that may need proxy.ts through the same policy as the server entry,
// and give every public file and build asset next.config's headers() and
// Next.js's Range answers, as Next.js does: on Nitro's static handler's own
// answers (static-headers.ts wraps it) and on serve()'s below (withNextRange),
// never decided by a response.
import { fileURLToPath } from "node:url";
import { definePlugin } from "nitro";
import { staticMiddleware } from "srvx/static";
import type * as RequestPipeline from "./next/request.ts";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as registration from "./instrumentation-startup.ts";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as publicPaths from "./static-proxy-path.ts";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as staticHandlers from "./static-handler.ts";

const {
  assetIdentity, canonicalPathOf, canonicalSpelling, devPublicPath,
  hiddenPublicFile, hiddenPublicFileResponse,
} = publicPaths;
const { applyNextStaticMime, installStaticHeaders, isByteRangeRequest, withNextRange } = staticHandlers;

const isAssetMethod = (method: string) => method === "GET" || method === "HEAD";

// Nitro indexes decoded filename IDs, including an implicit directory index and precompressed variants.
// Keep these aliases in the guard as well as the files themselves. A spelling other than a file's own
// (static-proxy-path.ts: assetIdentity, canonicalSpelling) is never served: it's sent to the file's own.
const pathForAsset = assetIdentity;

// The generated Nitro entry supplies its virtual inventory and app-specific
// pipeline. This module can also be loaded by Node without the bundler.
export default (
  assetFiles: Record<string, { path: string; encoding?: string }>,
  staticHandler: unknown,
  globalMiddleware: readonly unknown[],
  rules: RequestPipeline.HeaderRules,
  policy: RequestPipeline.Pipeline,
  request: Pick<
    typeof RequestPipeline, "applyStaticHeaders" | "bindPublicAssets" | "claimRuleHeaders" | "continuePublicRequest" | "HeaderRuleError" | "otherAnswersWithRuleHeaders" | "proxyCoversPath" | "reportHeaderRule" | "ruleErrorResponse" | "runNextPipeline" | "staticFileHeadersFrom" | "withStaticHeaders"
  >,
  // Another layer serves the public files proxy.ts doesn't cover (static-proxy-entry.ts says how to opt in).
  filesServedElsewhere = false,
  publicMime?: staticHandlers.PublicMimeProfile,
) => definePlugin((nitro) => {
  const startup = nitro as { ready?: Promise<unknown> };
  // The server takes nitro.fetch once the plugins that run synchronously are done. If an earlier plugin
  // was async (Nitro then sets nitro.ready and runs this one later), the override below would never be
  // called and covered files would be served without proxy.ts: don't start. The migration lists this
  // plugin first, so it always runs synchronously, before the server starts listening.
  if (startup.ready !== undefined) {
    const message = "[next-to-start] src/start/static-proxy-entry.ts ran after an async Nitro plugin, so its public-file guard can't take effect; list it first in nitro({ plugins })";
    console.error(message);
    // A production server that stayed up would answer 500 to everything and pass a port-only health
    // check: it exits instead. (vite dev reports the error and keeps the dev server.)
    if ((import.meta as { env?: { PROD?: boolean } }).env?.PROD === true) process.exit(1);
    throw new Error(message);
  }
  const { bindPublicAssets, continuePublicRequest, HeaderRuleError, proxyCoversPath, reportHeaderRule, ruleErrorResponse, runNextPipeline, staticFileHeadersFrom, withStaticHeaders } = request;
  // Nitro's own answers for files that don't need the proxy: its static handler, wrapped in place.
  installStaticHeaders(nitro, staticHandler, globalMiddleware, rules, policy.config, request, filesServedElsewhere, "src/start/static-proxy-entry.ts", publicMime, "/_next/static/");
  const base = policy.config.basePath ?? "";
  const exact = new Set<string>();
  const guarded = new Set<string>();
  for (const [id, item] of Object.entries(assetFiles)) {
    const path = item.encoding ? id.replace(/\.(?:gz|br|zst)$/, "") : id;
    exact.add(path);
    exact.add(id);
    if (proxyCoversPath(policy, path)) guarded.add(path);
    if (proxyCoversPath(policy, id) || guarded.has(path)) guarded.add(id);
    if (path.endsWith("/index.html")) {
      const index = path.slice(0, -"/index.html".length) || "/";
      if (proxyCoversPath(policy, path) || proxyCoversPath(policy, index)) guarded.add(index);
    }
  }

  const main = (globalThis as { __nitro_main__?: string }).__nitro_main__;
  const isDev = import.meta.env.DEV;
  const devPublicDir = process.env.NEXT_TO_START_DEV_PUBLIC_DIR;
  const dir = isDev ? devPublicDir : main && fileURLToPath(new URL("../public/", main));
  if (!dir) throw new Error("Could not locate proxy-aware public assets");
  const serveFile = staticMiddleware({ dir, maxAge: 0, compress: false, encodings: true, ranges: false });
  const serveBuildAsset = staticMiddleware({ dir, maxAge: 31536000, immutable: true, compress: false, encodings: true, ranges: false });
  const devAsset = (pathname: string) => devPublicPath(dir, base, pathname);
  const indexed = (pathname: string) => {
    if (!isDev) return exact.has(pathForAsset(pathname));
    // Include rejected spellings here so a rewrite cannot fall back to a
    // different handler. They never get a static response.
    return devAsset(pathname) !== undefined;
  };
  const devNeedsProxy = (asset: ReturnType<typeof devAsset>) => {
    if (!asset) return false;
    if (asset === "noncanonical") return true;
    return proxyCoversPath(policy, asset.path) || proxyCoversPath(policy, asset.file) ||
      proxyCoversPath(policy, asset.file.replace(/\.(?:gz|br|zst)$/, ""));
  };
  const needsProxy = (pathname: string) =>
    isDev ? devNeedsProxy(devAsset(pathname)) : guarded.has(pathForAsset(pathname));
  // One rule in every mode: the spelling must be the file's own. In dev, devPublicPath's "noncanonical"
  // also catches a spelling the disk resolves differently (case, normalization); it takes a decoded
  // escape (`/%67ate`) as canonical, which canonicalSpelling doesn't.
  const canonical = (pathname: string) => canonicalSpelling(pathname) && (!isDev || devAsset(pathname) !== "noncanonical");
  /**
   * Where a non-canonical spelling of a covered file is sent: that file's own canonical path (its indexed
   * identity, encoded) with the request's query, never the request's raw path. Null (a 404) when the
   * identity isn't a covered file, isn't itself canonical (no redirect loop), or wouldn't stay on this
   * site; a spelling the disk resolves differently (case) stays a 404, as under Next.js.
   */
  // The public file's own path for another spelling of it (every public file; see static-proxy-path.ts).
  const ownPath = (pathname: string) =>
    canonicalPathOf(pathname, (identity) => (isDev ? typeof devAsset(identity) === "object" : exact.has(identity)));
  const canonicalLocation = (url: URL): string | null => {
    const path = ownPath(url.pathname);
    return path && canonical(path) && needsProxy(path) ? path + url.search : null;
  };
  const serve = async (request: Request): Promise<Response | undefined> => {
    if (!isAssetMethod(request.method)) return;
    const url = new URL(request.url);
    if (base && !url.pathname.startsWith(`${base}/`)) return;
    // A hidden file in public/ is never served, even as a rewrite destination: Next.js refuses it.
    if (hiddenPublicFile(dir, base, url.pathname)) return hiddenPublicFileResponse(isDev);
    if (isDev) {
      const asset = devAsset(url.pathname);
      if (asset === "noncanonical") return new Response(null, { status: 404 });
      if (!asset) return;
      // The policy checked this directory's actual index, not srvx's sibling
      // .html fallback. Ask the file server for that exact entry.
      if (asset.file !== asset.path) {
        url.pathname = `${url.pathname.replace(/\/$/, "")}/index.html`;
        request = new Request(url, request);
      }
    } else if (!indexed(url.pathname)) return;
    const buildAsset = url.pathname.startsWith(`${base}/_next/static/`);
    if (base) {
      url.pathname = url.pathname.slice(base.length);
      request = new Request(url, request);
    }
    // Next.js's static files are never compressed, and a Range request needs the identity bytes to slice; srvx's
    // own range reader is off (ranges: false) so withNextRange answers every Range as Next.js's send does.
    const rangeRequest = request;
    if (isByteRangeRequest(request)) {
      const headers = new Headers(request.headers);
      headers.delete("accept-encoding");
      request = new Request(request.url, { method: request.method, headers, signal: request.signal });
    }
    // srvx calls next() when it has no such file: a sentinel response, read back as "not a static file".
    const missing = new Response(null, { status: 404 });
    const served = await (buildAsset ? serveBuildAsset : serveFile)(request, () => missing);
    if (served === missing) return undefined;
    if (!isDev && !buildAsset && (served.status === 200 || served.status === 206)) {
      applyNextStaticMime(served.headers, url.pathname, publicMime);
    }
    // srvx sets the right age but omits the public directive Next writes for static files.
    const cacheControl = served.headers.get("Cache-Control");
    if (cacheControl === "max-age=0" || cacheControl === "max-age=31536000, immutable")
      served.headers.set("Cache-Control", `public, ${cacheControl}`);
    return withNextRange(rangeRequest, served, isDev ? "dev" : "built");
  };
  bindPublicAssets({
    has: indexed,
    needsProxy,
    canonical,
    canonicalLocation: (pathname) => canonicalLocation(new URL(pathname, "http://n")),
    canonicalPathOf: ownPath,
    serve,
  });

  /** serve()'s own answer for a public file (it answers only for one, or 404 for a spelling it refuses). */
  const withFileHeaders = (request: Request, response: Response): Response => {
    if (![200, 206, 304, 416].includes(response.status)) return response;
    try {
      return withStaticHeaders(response, staticFileHeadersFrom(rules, request, policy.config));
    } catch (error) {
      // A configured header this request can't carry: the request fails, as on Next.js; the file isn't sent without it.
      if (!(error instanceof HeaderRuleError)) throw error;
      reportHeaderRule(error);
      void response.body?.cancel();
      return ruleErrorResponse();
    }
  };
  // Every answer the server gives without the server entry or the static handler (a route another plugin registered
  // with Nitro, a route rule, Nitro's error handler) gets next.config's headers() too, as on Next.js.
  const fetch = request.otherAnswersWithRuleHeaders(rules, policy.config, nitro.fetch);
  const outcome = registration.instrumentationStartup(nitro);
  nitro.fetch = async (request) => {
    if (!isAssetMethod(request.method)) return fetch(request);
    // The public-file fast paths bypass H3. Wait for startup and delegate a
    // failed register() to H3 for the same error response as a page.
    if (startup.ready) await startup.ready;
    if (outcome.error) return fetch(request);
    const pathname = new URL(request.url).pathname;
    // A hidden public file goes through proxy.ts when the proxy covers it (as on Next.js); otherwise it
    // is refused here before either file server can answer with its bytes.
    if (hiddenPublicFile(dir, base, pathname) && !needsProxy(pathname)) return hiddenPublicFileResponse(isDev);
    const asset = isDev ? devAsset(pathname) : undefined;
    if (asset === "noncanonical") {
      // As below: a covered file's other spelling goes to its own (a disk-only difference such as case stays 404).
      const location = canonicalLocation(new URL(request.url));
      return location ? new Response(null, { status: 308, headers: { location } }) : new Response(null, { status: 404 });
    }
    if (!(isDev ? devNeedsProxy(asset) : needsProxy(pathname))) {
      // In vite dev, serve() is the file server for a public file (it answers only for one).
      if (asset) return serve(request).then(response => (response ? withFileHeaders(request, response) : fetch(request)));
      // Built: Nitro's static handler, wrapped above, adds them to its own answers.
      return fetch(request);
    }
    // A covered file by another spelling than its own: the proxy would see a path its code may not
    // recognize, so it is never served.
    if (!canonical(pathname)) {
      // Sent to its own spelling, where proxy.ts runs on the path its code expects (Next.js redirects a
      // doubled slash the same way); the bytes are never served under another spelling.
      const location = canonicalLocation(new URL(request.url));
      return location ? new Response(null, { status: 308, headers: { location } }) : new Response(null, { status: 404 });
    }
    if (!proxyCoversPath(policy, pathname)) return new Response(null, { status: 404 });
    return runNextPipeline(request, policy, next =>
      needsProxy(new URL(next.url).pathname)
        ? new Response(null, { status: 404 })
        : continuePublicRequest(next, (continued) =>
            hiddenPublicFile(dir, base, new URL(continued.url).pathname) ? hiddenPublicFileResponse(isDev) : fetch(continued)));
  };
});
