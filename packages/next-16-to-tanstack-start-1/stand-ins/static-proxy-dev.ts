// Vite serves public files before delegating to Nitro. Forward public URLs to
// the Nitro worker first, including requests arriving before a watcher update.
import { resolve } from "node:path";
import { NodeRequest, sendNodeResponse } from "srvx/node";
import type { DevEnvironment, Plugin } from "vite";
import { devPublicPath } from "./static-proxy-path";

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
      const nitro = server.environments.nitro as DevEnvironment & { dispatchFetch(request: Request): Promise<Response> };
      server.middlewares.use((req, res, next) => {
        if (!req.url || (req.method !== "GET" && req.method !== "HEAD")) return next();
        // Check the origin-form path before URL parsing changes its spelling.
        const asset = devPublicPath(dir, base, req.url.split(/[?#]/, 1)[0] ?? "");
        if (!asset) return next();
        if (asset === "noncanonical") {
          res.statusCode = 404;
          res.end();
          return;
        }
        void nitro.dispatchFetch(new NodeRequest({ req, res })).then(response => sendNodeResponse(res, response), next);
      });
    },
  };
}
