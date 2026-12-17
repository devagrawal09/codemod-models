// Vite serves public files before delegating to Nitro. Forward public URLs to
// the Nitro worker first, including requests arriving before a watcher update.
import { readFileSync, realpathSync } from "node:fs";
import { posix, resolve } from "node:path";
import { NodeRequest, sendNodeResponse } from "srvx/node";
import { normalizePath, type DevEnvironment, type Plugin } from "vite";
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
  for (const path of [...paths]) {
    if (base && fold(path).startsWith(`${fold(base)}/`)) paths.add(path.slice(base.length));
  }
  for (const path of paths) {
    const fsPath = /^\/+@fs\/+(.*)$/i.exec(path)?.[1];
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

export function staticProxyDev(base: string): Plugin {
  let publicDir = "";
  return {
    name: "next-to-start:proxy-dev-public",
    apply: "serve",
    enforce: "pre",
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
    // The deny above is for URLs. Server code may import a module from public/ (nodejs.org's
    // next.json.mjs imports ./public/blog-data.json), as it can on Next.js: Vite's fs check would refuse
    // to load it, so server environments read it here. Browser requests still go through the middleware.
    load(id) {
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
