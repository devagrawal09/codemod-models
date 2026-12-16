// Vite serves public files before delegating to Nitro. Forward public URLs to
// the Nitro worker first, including requests arriving before a watcher update.
import { readdirSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { NodeRequest, sendNodeResponse } from "srvx/node";
import type { DevEnvironment, Plugin } from "vite";

export function staticProxyDev(base: string): Plugin {
  let publicDir = "";
  return {
    name: "next-to-start:proxy-dev-public",
    apply: "serve",
    enforce: "pre",
    config(config) {
      if (config.publicDir !== false)
        publicDir = resolve(config.root ?? ".", config.publicDir ?? "public");
    },
    configEnvironment(name, config) {
      if (name === "nitro") return {
        define: { ...config.define, "process.env.NEXT_TO_START_DEV_PUBLIC_DIR": JSON.stringify(publicDir) },
      };
    },
    configureServer(server) {
      const dir = server.config.publicDir;
      if (!dir) return;
      const files = new Set<string>();
      const inside = (file: string) => {
        const rel = relative(dir, file);
        return rel && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
      };
      const scan = (folder: string) => {
        let entries;
        try { entries = readdirSync(folder, { withFileTypes: true }); }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
          throw error;
        }
        for (const entry of entries) {
          const file = resolve(folder, entry.name);
          if (entry.isDirectory()) scan(file);
          else if (entry.isFile()) files.add(file);
        }
      };
      scan(dir);
      server.watcher.on("add", file => { if (inside(file)) files.add(file); });
      server.watcher.on("unlink", file => files.delete(file));
      const nitro = server.environments.nitro as DevEnvironment & { dispatchFetch(request: Request): Promise<Response> };
      server.middlewares.use((req, res, next) => {
        if (!req.url || (req.method !== "GET" && req.method !== "HEAD")) return next();
        let pathname: string;
        try {
          pathname = new URL(req.url, "http://localhost").pathname;
          if (base && !pathname.startsWith(`${base}/`)) return next();
          pathname = decodeURI(pathname.slice(base.length));
        } catch {
          return next();
        }
        const file = resolve(dir, `.${pathname}`);
        if (!inside(file)) return next();
        if (!files.has(file)) {
          try { if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return next(); }
          catch { return next(); }
          files.add(file);
        }
        void nitro.dispatchFetch(new NodeRequest({ req, res })).then(response => sendNodeResponse(res, response), next);
      });
    },
  };
}
