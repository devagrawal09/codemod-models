// Vite serves public files before delegating to Nitro. Forward public URLs to
// the Nitro worker first, including requests arriving before a watcher update.
import { createReadStream, readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, posix, relative, resolve, sep } from "node:path";
import { NodeRequest, sendNodeResponse } from "srvx/node";
import { normalizePath, type DevEnvironment, type Plugin } from "vite";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import { devPublicPath } from "./static-proxy-path.ts";

// Match conservatively on filesystems that ignore case or Unicode normalization.
const fold = (path: string) => path.normalize("NFC").toLowerCase();
const contains = (dir: string, path: string) =>
  path === dir || path.startsWith(dir.endsWith("/") ? dir : `${dir}/`);
const realPath = (path: string) => {
  try { return normalizePath(realpathSync.native(path)); }
  catch { return undefined; }
};
// Vite replaces, rather than extends, its defaults when a deny list is supplied.
const defaultDeny = [".env", ".env.*", "*.{crt,pem,key,p12,pfx,cer,der}", ".npmrc", ".yarnrc.yml", "**/.git/**"];

/** Public files have one URL namespace, not Vite project and filesystem URLs. */
function publicFileAccess(root: string, dir: string, base: string, pathname: string) {
  if (!pathname.startsWith("/")) return false;
  const paths = new Set<string>();
  const addPath = (value: string) => {
    const path = value.replaceAll("\\", "/");
    paths.add(path);
    paths.add(posix.normalize(path));
  };
  addPath(pathname);
  try { addPath(decodeURIComponent(pathname)); }
  catch { /* Vite can fall back to the literal spelling. */ }
  const publicDirs = [fold(normalizePath(dir))];
  const realDir = realPath(dir);
  if (realDir) publicDirs.push(fold(realDir));
  const inPublic = (file: string) => publicDirs.some(parent => contains(parent, fold(file)));
  for (const path of Array.from(paths)) {
    if (base && fold(path).startsWith(`${fold(base)}/`)) paths.add(path.slice(base.length));
  }
  for (const path of paths) {
    const prefix = /^\/+@fs\/+/i.exec(path);
    const fsPath = prefix && !/[\r\n\u2028\u2029]/.test(path) ? path.slice(prefix[0].length) : undefined;
    // Check the lexical path as well as the filesystem's actual resolution.
    // Keep dot segments for realpath: a symlink can change what `..` means.
    const file = fsPath === undefined ? `${normalizePath(root)}${path}`
      : process.platform === "win32" && /^[A-Z]:\//i.test(fsPath) ? fsPath : `/${fsPath}`;
    if (inPublic(normalizePath(file))) return true;
    const real = realPath(file);
    if (real && inPublic(real)) return true;
  }
  return false;
}

// The image types Next.js imports as static media (`import logo from "@/public/logo.png"`), and their types.
const IMPORTED_IMAGE = /\.(png|jpe?g|gif|webp|avif|ico|bmp)$/i;
const IMAGE_TYPES: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif",
  ico: "image/x-icon", bmp: "image/bmp", svg: "image/svg+xml",
};
const PUBLIC_IMAGE = "\0next-to-start:public-image:";

export function staticProxyDev(base: string): Plugin {
  let publicDir = "";
  // An image in public/ that a module imports, by the URL its import gives: Next.js makes it a build asset
  // (`/_next/static/media/...`) whatever proxy.ts does at its public path, and so does `vite build` here
  // (`/_next/static/<name>-<hash>`). Vite would give `/public/...`, which the guard below refuses, so in
  // vite dev it gets `<base>/_next/static/media/<path>`, served from this list only: a file no module
  // imports has no such URL.
  const imported = new Map<string, string>();
  const mediaPrefix = `${base}/_next/static/media/`;
  const inPublic = (file: string) => {
    const dir = realPath(publicDir);
    const rel = dir && relative(dir, file);
    return rel && !rel.startsWith("..") && !isAbsolute(rel) ? rel.split(sep).join("/") : null;
  };
  return {
    name: "next-to-start:proxy-dev-public",
    apply: "serve",
    enforce: "pre",
    resolveId: {
      order: "pre",
      async handler(source, importer, options) {
        if (!publicDir || !importer || source.startsWith("\0") || source.includes("?")) return null;
        // Only the checked static image wrapper requests a public SVG as an
        // asset. Leave ordinary SVG imports (including SVGR) to their owners.
        const markedSvg = importer.startsWith("\0next-to-start:public-image-static:") && /\.svg$/i.test(source);
        if (!markedSvg && !IMPORTED_IMAGE.test(source)) return null;
        const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
        if (!resolved || resolved.external || resolved.id.startsWith("\0") || resolved.id.includes("?")) return null;
        const file = realPath(resolved.id);
        const rel = file && (markedSvg ? /\.svg$/i.test(file) : IMPORTED_IMAGE.test(file)) ? inPublic(file) : null;
        if (!file || !rel) return null;
        const url = mediaPrefix + rel.split("/").map(encodeURIComponent).join("/");
        imported.set(url, file);
        return PUBLIC_IMAGE + url;
      },
    },
    config(config, { isPreview }) {
      // Nitro's preview loader serves .output/public ahead of its own server
      // entry, including ahead of the matcher installed in that entry.
      if (isPreview) throw new Error("vite preview is disabled for apps with a Next proxy. Run npm start to preview the built Nitro server.");
      if (config.publicDir === false || config.publicDir === "") return;
      publicDir = resolve(config.root ?? ".", config.publicDir ?? "public");
      const dirs = new Set([normalizePath(publicDir), realPath(publicDir)]);
      const deny = [...dirs].flatMap(dir => dir ? [`${dir.replace(/[[\]{}()*?+!\\]/g, "\\$&")}/**`] : []);
      return { server: { fs: { deny: [...(config.server?.fs?.deny ? [] : defaultDeny), ...deny] } } };
    },
    configEnvironment(name, config) {
      if (name === "nitro") return {
        define: { ...config.define, "process.env.NEXT_TO_START_DEV_PUBLIC_DIR": JSON.stringify(publicDir) },
      };
      return undefined;
    },
    // The deny above is for URLs. Server code may import a module from public/ (the fixture's
    // next.json.mjs imports ./public/blog-data.json), as it can on Next.js: Vite's fs check would refuse
    // to load it, so server environments read it here. Browser requests still go through the middleware.
    load(id) {
      if (id.startsWith(PUBLIC_IMAGE)) return `export default ${JSON.stringify(id.slice(PUBLIC_IMAGE.length))};`;
      if (!publicDir || this.environment.config.consumer !== "server" || id.includes("?") || id.startsWith("\0")) return null;
      if (!/\.(?:json|[cm]?[jt]sx?)$/.test(id)) return null;
      const dirs = [normalizePath(publicDir), realPath(publicDir)].flatMap(dir => dir ? [fold(dir)] : []);
      const file = realPath(id) ?? normalizePath(id);
      if (!dirs.some(dir => contains(dir, fold(normalizePath(id))) || contains(dir, fold(file)))) return null;
      return readFileSync(file, "utf8");
    },
    configureServer(server) {
      const dir = server.config.publicDir;
      if (!dir) return;
      const nitro = server.environments["nitro"] as DevEnvironment & { dispatchFetch(request: Request): Promise<Response> };
      server.middlewares.use((req, res, next) => {
        if (!req.url) return next();
        // Check the origin-form path before URL parsing changes its spelling.
        const pathname = req.url.split(/[?#]/, 1)[0] ?? "";
        // An imported public image, by the exact URL its import gave (any other spelling isn't in the list).
        const image = (req.method === "GET" || req.method === "HEAD") && pathname.startsWith(mediaPrefix) ? imported.get(pathname) : undefined;
        if (image) {
          // Still that file, still in public/ (not swapped for a link elsewhere since it was imported).
          const file = realPath(image);
          const info = file && inPublic(file) ? statSync(file, { throwIfNoEntry: false }) : undefined;
          if (file && info?.isFile()) {
            res.statusCode = 200;
            res.setHeader("content-type", IMAGE_TYPES[file.slice(file.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream");
            res.setHeader("content-length", String(info.size));
            res.setHeader("cache-control", "no-cache");
            res.setHeader("x-content-type-options", "nosniff");
            if (req.method === "HEAD") return void res.end();
            createReadStream(file).on("error", () => res.destroy()).pipe(res);
            return;
          }
        }
        const blocked = publicFileAccess(server.config.root, dir, base, pathname);
        const asset = !blocked && (req.method === "GET" || req.method === "HEAD")
          ? devPublicPath(dir, base, pathname) : undefined;
        if (blocked) {
          res.statusCode = 404;
          res.end();
          return;
        }
        if (!asset) return next();
        // A non-canonical spelling goes to Nitro's public-file guard too: it sends a covered file's other
        // spelling to its own (308) and answers 404 otherwise, never serving the file.
        void nitro.dispatchFetch(new NodeRequest({ req, res })).then(response => sendNodeResponse(res, response), next);
      });
    },
  };
}
