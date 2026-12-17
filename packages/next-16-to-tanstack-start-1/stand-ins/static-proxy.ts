// Nitro's public files are normally served before Start's server entry. Put
// assets that may need proxy.ts through the same policy as the server entry.
import { fileURLToPath } from "node:url";
import { definePlugin } from "nitro";
import { staticMiddleware } from "srvx/static";
import type * as RequestPipeline from "./next/request.ts";
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as publicPaths from "./static-proxy-path.ts";

const { assetIdentity, canonicalPathOf, canonicalSpelling, devPublicPath } = publicPaths;

const isAssetMethod = (method: string) => method === "GET" || method === "HEAD";

// Nitro indexes decoded filename IDs, including an implicit directory index and precompressed variants.
// Keep these aliases in the guard as well as the files themselves. A spelling other than a file's own
// (static-proxy-path.ts: assetIdentity, canonicalSpelling) is never served: it's sent to the file's own.
const pathForAsset = assetIdentity;

// The generated Nitro entry supplies its virtual inventory and app-specific
// pipeline. This module can also be loaded by Node without the bundler.
export default (
  assetFiles: Record<string, { path: string; encoding?: string }>,
  policy: RequestPipeline.Pipeline,
  { bindPublicAssets, continuePublicRequest, proxyCoversPath, runNextPipeline }: Pick<
    typeof RequestPipeline, "bindPublicAssets" | "continuePublicRequest" | "proxyCoversPath" | "runNextPipeline"
  >,
  guardProxyAssets = true,
) => definePlugin((nitro) => {
  // The server takes nitro.fetch once the plugins that run synchronously are done. If an earlier plugin
  // was async (Nitro then sets nitro.ready and runs this one later), the override below would never be
  // called and covered files would be served without proxy.ts: don't start. The migration lists this
  // plugin first, so it always runs synchronously, before the server starts listening.
  if ((nitro as { ready?: unknown }).ready !== undefined) {
    const message = "[next-to-start] src/start/static-proxy-entry.ts ran after an async Nitro plugin, so its public-file guard can't take effect; list it first in nitro({ plugins })";
    console.error(message);
    // A production server that stayed up would answer 500 to everything and pass a port-only health
    // check: it exits instead. (vite dev reports the error and keeps the dev server.)
    if ((import.meta as { env?: { PROD?: boolean } }).env?.PROD === true) process.exit(1);
    throw new Error(message);
  }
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
  const serveFile = staticMiddleware({ dir, maxAge: 0, compress: false, encodings: true });
  const serveBuildAsset = staticMiddleware({ dir, maxAge: 31536000, immutable: true, compress: false, encodings: true });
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
    // srvx calls next() when it has no such file: a sentinel response, read back as "not a static file".
    const missing = new Response(null, { status: 404 });
    const served = await (buildAsset ? serveBuildAsset : serveFile)(request, () => missing);
    if (served === missing) return undefined;
    // srvx sets the right age but omits the public directive Next writes for static files.
    const cacheControl = served.headers.get("Cache-Control");
    if (cacheControl === "max-age=0" || cacheControl === "max-age=31536000, immutable")
      served.headers.set("Cache-Control", `public, ${cacheControl}`);
    return served;
  };
  if (guardProxyAssets) bindPublicAssets({
    has: indexed,
    needsProxy,
    canonical,
    canonicalLocation: (pathname) => canonicalLocation(new URL(pathname, "http://n")),
    canonicalPathOf: ownPath,
    serve,
  });

  const fetch = nitro.fetch;
  nitro.fetch = (request) => {
    if (!isAssetMethod(request.method)) return fetch(request);
    const pathname = new URL(request.url).pathname;
    const asset = isDev ? devAsset(pathname) : undefined;
    // Nitro (and Vite's public middleware) can otherwise answer before the
    // default trailing-slash redirect, even for files without a proxy matcher.
    if (!policy.config.trailingSlash && !policy.config.skipTrailingSlashRedirect &&
        pathname !== "/" && pathname.endsWith("/") && canonical(pathname) &&
        (isDev ? typeof asset === "object" && asset.file === asset.path : indexed(pathname))) {
      return runNextPipeline(request, policy, fetch);
    }
    if (!guardProxyAssets) return fetch(request);
    if (asset === "noncanonical") {
      // As below: a covered file's other spelling goes to its own (a disk-only difference such as case stays 404).
      const location = canonicalLocation(new URL(request.url));
      return location ? new Response(null, { status: 308, headers: { location } }) : new Response(null, { status: 404 });
    }
    if (!(isDev ? devNeedsProxy(asset) : needsProxy(pathname))) {
      if (asset) return serve(request).then(response => response ?? fetch(request));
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
        : continuePublicRequest(next, fetch));
  };
});
