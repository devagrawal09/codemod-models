// Nitro's public files are normally served before Start's server entry. Put
// assets that may need proxy.ts through the same policy as the server entry.
import { fileURLToPath } from "node:url";
import { definePlugin } from "nitro";
import { staticMiddleware } from "srvx/static";
import type * as RequestPipeline from "./next/request.ts";
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import { devPublicPath } from "./static-proxy-path.ts";

const isAssetMethod = (method: string) => method === "GET" || method === "HEAD";

// Nitro indexes decoded filename IDs, including an implicit directory index and
// precompressed variants. Keep these aliases in the guard as well as the files
// themselves. Until page/static path normalization is shared, an ambiguous spelling
// must never serve a file the canonical pathname would send through proxy.ts.
function pathForAsset(pathname: string): string {
  const path = pathname.endsWith("/") ? pathname.slice(0, -1) || "/" : pathname;
  try {
    return path.includes("%") ? decodeURIComponent(path.replace(/%2f/gi, "%252F")) : path;
  } catch {
    return path;
  }
}

// The generated Nitro entry supplies its virtual inventory and app-specific
// pipeline. This module can also be loaded by Node without the bundler.
export default (
  assetFiles: Record<string, { path: string; encoding?: string }>,
  policy: RequestPipeline.Pipeline,
  { bindPublicAssets, continuePublicRequest, proxyCoversPath, runNextPipeline }: Pick<
    typeof RequestPipeline, "bindPublicAssets" | "continuePublicRequest" | "proxyCoversPath" | "runNextPipeline"
  >,
) => definePlugin((nitro) => {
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
    return (await (buildAsset ? serveBuildAsset : serveFile)(request, () => undefined)) ?? undefined;
  };
  bindPublicAssets({
    has: indexed,
    needsProxy,
    serve,
  });

  const fetch = nitro.fetch;
  nitro.fetch = (request) => {
    if (!isAssetMethod(request.method)) return fetch(request);
    const pathname = new URL(request.url).pathname;
    const asset = isDev ? devAsset(pathname) : undefined;
    if (asset === "noncanonical") return new Response(null, { status: 404 });
    if (!(isDev ? devNeedsProxy(asset) : needsProxy(pathname))) {
      if (asset) return serve(request).then(response => response ?? fetch(request));
      return fetch(request);
    }
    if (!proxyCoversPath(policy, pathname)) return new Response(null, { status: 404 });
    return runNextPipeline(request, policy, next =>
      needsProxy(new URL(next.url).pathname)
        ? new Response(null, { status: 404 })
        : continuePublicRequest(next, fetch));
  };
});
