// next.config's headers() on the public files `vite dev` serves itself, and the refusal of hidden files in public/
// (a hidden last path segment, as Next.js's send with no dotfiles option refuses it; dot directories such as
// `.well-known/` still serve their files), for an app without proxy.ts (with one, static-proxy-dev.ts
// sends public files to the server, which adds headers and refuses hidden files). Written by the Next.js to TanStack
// Start codemod. Vite's own public-file middleware (viteServePublicMiddleware) is wrapped; a response gets headers
// only when that middleware writes its head itself, before passing the request on; they're worked out then, never
// before Vite's middleware runs. It passes on everything that isn't a public file, import and ?url requests included,
// so modules, /@fs/ and the app's own answers are never touched. Hidden public files are refused with or without
// headers() rules. Vite-served public files also use Next.js range handling.
import { lstatSync, realpathSync, statSync } from "node:fs";
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from "node:http";
import { extname, normalize, resolve, sep } from "node:path";
import type { Nitro } from "nitro/types";
import { staticMiddleware } from "srvx/static";
import type { Plugin } from "vite";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as request from "./next/request.ts";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as publicPaths from "./static-proxy-path.ts";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- an error only where the tsconfig disallows the extension, so @ts-expect-error can fail
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as staticRange from "./static-handler.ts";

const { HeaderRuleError, mergeVary, reportHeaderRule, staticFileHeadersFrom, STATIC_FILE_HEADERS, STATIC_FILE_ONLY_HEADERS } = request;
const { devPublicPath, hiddenPublicFile, devHiddenPublicFileStatus, hiddenPublicPath } = publicPaths;

const fold = (path: string) => path.normalize("NFC").toLowerCase();
const contains = (dir: string, path: string) => path === dir || path.startsWith(dir.endsWith("/") ? dir : `${dir}/`);
const pathOf = (path: string) => normalize(path).replaceAll("\\", "/");

/** Vite's own special routes to a file under public/: /public/<path>, and /@fs/<absolute path>. */
function hiddenViaViteRoute(dir: string, base: string, pathname: string): boolean {
  if (!hiddenPublicPath(pathname)) return false;
  for (const prefix of base ? [`${base}/public/`, "/public/"] : ["/public/"]) {
    if (pathname.startsWith(prefix)) return hiddenPublicFile(dir, base, `${base}/${pathname.slice(prefix.length)}`);
  }
  const basePrefix = base ? `${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/` : "";
  const fsPath = new RegExp(`^(?:${basePrefix})?/+@fs/+(.*)$`, "i").exec(pathname)?.[1];
  if (fsPath === undefined) return false;
  let decoded = fsPath;
  try { decoded = decodeURIComponent(fsPath); } catch { /* A broken escape: the path as it came. */ }
  const file = process.platform === "win32" && /^[A-Z]:\//i.test(decoded) ? decoded : `/${decoded}`;
  const publicDirs = new Set([fold(pathOf(dir))]);
  try { publicDirs.add(fold(pathOf(realpathSync.native(dir)))); } catch { /* No such directory: only its given path. */ }
  const candidates = new Set([fold(pathOf(file))]);
  try { candidates.add(fold(pathOf(realpathSync.native(file)))); } catch { /* No such file: only its given path. */ }
  return [...candidates].some((candidate) => [...publicDirs].some((parent) => contains(parent, candidate)));
}
type NextConfig = request.NextConfig;

type Middleware = (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => void;

/** The rule headers onto the head Vite's public middleware is about to send, with withStaticHeaders's policy. */
export function applyToHead(res: Pick<ServerResponse, "getHeader" | "hasHeader" | "setHeader" | "removeHeader">, given: OutgoingHttpHeaders | undefined, add: Headers): void {
  const nameIn = (key: string) => Object.keys(given ?? {}).find((name) => name.toLowerCase() === key);
  const has = (key: string) => res.hasHeader(key) || nameIn(key) !== undefined;
  const get = (key: string): string | null => {
    const name = nameIn(key);
    const value = name !== undefined && given ? given[name] : res.getHeader(key);
    return value === undefined ? null : Array.isArray(value) ? value.join(", ") : String(value);
  };
  const put = (key: string, value: string | string[]) => {
    const name = nameIn(key);
    if (given && name !== undefined) Reflect.deleteProperty(given, name);
    res.setHeader(key, value);
  };
  const keys = [...add.keys()].filter((key) => !STATIC_FILE_ONLY_HEADERS.includes(key) && !(STATIC_FILE_HEADERS.includes(key) && has(key)));
  if (keys.length === 0) return;
  for (const key of keys) {
    if (key === "set-cookie" || key === "vary") continue;
    put(key, add.get(key) ?? "");
  }
  const vary = mergeVary(get("vary"), add.get("vary"));
  if (vary !== null) put("vary", vary);
  // Every Set-Cookie: what the responder set, then every rule's.
  const cookies = add.getSetCookie();
  if (cookies.length) {
    const name = nameIn("set-cookie");
    const set = name !== undefined && given ? given[name] : res.getHeader("set-cookie");
    const before = set === undefined ? [] : Array.isArray(set) ? set.map(String) : [String(set)];
    put("set-cookie", [...before, ...cookies]);
  }
  if (!add.has("cache-control") && !has("cache-control")) put("cache-control", "public, max-age=0");
}

/**
 * Vite's public-file middleware wrapped: it's called at once, unchanged, and nothing else runs before it. Only a head
 * it writes itself (before passing the request on) gets the rules, worked out right there (the baked rules are in hand,
 * so synchronously). writeHead is put back before anything else runs: before the head is written, and before the
 * request is passed on. If the rules can't be produced, the file isn't sent without them: the answer is a 500 with no
 * body (as on Next.js), reported once per rule.
 */
export function withPublicHeaders(original: Middleware, headersFor: (req: IncomingMessage) => Headers, onError: (error: unknown) => void = console.error): Middleware {
  return function nextToStartPublicHeaders(req, res, next) {
    if (req.method !== "GET" && req.method !== "HEAD") return original(req, res, next);
    const writeHead = res.writeHead;
    const restore = () => {
      res.writeHead = writeHead;
    };
    // Node's implicit head (a statusCode and end(), sirv's 416) goes through writeHead too.
    res.writeHead = function (this: ServerResponse, status: number, ...rest: unknown[]) {
      restore();
      try {
        const given = rest.find((item): item is OutgoingHttpHeaders => typeof item === "object" && item !== null && !Array.isArray(item));
        if (!res.hasHeader("accept-ranges") && !(given && Object.keys(given).some((name) => name.toLowerCase() === "accept-ranges")))
          res.setHeader("accept-ranges", "bytes");
        applyToHead(res, given, headersFor(req));
      } catch (error) {
        onError(error);
        // A 500 instead, and whatever the file server writes after this goes nowhere.
        for (const name of res.getHeaderNames()) res.removeHeader(name);
        const result = (writeHead as (status: number, ...rest: unknown[]) => ServerResponse).call(this, 500, { "content-length": "0", "cache-control": "no-store" });
        const end = res.end.bind(res);
        res.write = (() => true) as typeof res.write;
        res.end = (() => end()) as typeof res.end;
        return result;
      }
      return (writeHead as (status: number, ...rest: unknown[]) => ServerResponse).call(this, status, ...rest);
    } as typeof res.writeHead;
    try {
      original(req, res, (error?: unknown) => {
        // Not a public file (or an error): whoever answers next isn't the public-file server.
        restore();
        next(error);
      });
    } catch (error) {
      restore();
      throw error;
    }
  };
}

type SavedRange = {
  range: string;
  ifRange: string | undefined;
  hasIfRange: boolean;
  acceptEncoding: string | undefined;
  hasAcceptEncoding: boolean;
};

/**
 * Next.js's Range answer on a Vite dev public file: rewrite a bytes Range the way sirv serves it faithfully
 * (one range, open-ended, suffix, combined overlap), drop it for a whole-file answer (disjoint multiple, stale
 * If-Range), or return the observed Next.js error response. Returns false to let Vite's public middleware answer as before.
 */
function preparePublicRange(publicDir: string, req: IncomingMessage, res: ServerResponse, saved: WeakMap<IncomingMessage, SavedRange>): boolean {
  if (!publicDir || (req.method !== "GET" && req.method !== "HEAD")) return false;
  const raw = req.headers.range;
  const range = typeof raw === "string" ? raw : undefined;
  if (range === undefined || !/^ *bytes=/.test(range)) return false;
  const rawUrl = req.url ?? "/";
  if (rawUrl.startsWith("/@") || rawUrl.startsWith("/__") || /(\?|&)(?:import|url|raw|inline|worker)(?:&|=|$)/.test(rawUrl)) return false;
  const url = new URL(rawUrl, "http://localhost");
  let pathname: string;
  try {
    pathname = decodeURI(url.pathname);
  } catch {
    pathname = url.pathname;
  }
  if (!pathname.startsWith("/") || pathname.endsWith("/")) return false;
  const segments = pathname.slice(1).split("/");
  if (segments.some((segment) => segment === "" || segment.startsWith("."))) return false;
  const dir = resolve(publicDir);
  const file = resolve(dir, `.${pathname}`);
  if (!file.startsWith(dir.endsWith(sep) ? dir : dir + sep)) return false;
  let stats;
  try {
    stats = statSync(file);
  } catch {
    return false;
  }
  if (!stats.isFile()) return false;
  const ifRangeRaw = req.headers["if-range"];
  const ifRange = typeof ifRangeRaw === "string" ? ifRangeRaw : undefined;
  const responseHeaders = new Headers({ etag: `W/"${stats.size}-${stats.mtime.getTime()}"`, "last-modified": stats.mtime.toUTCString() });
  const headers = new Headers({ range });
  if (ifRange !== undefined) headers.set("if-range", ifRange);
  const plan = staticRange.nextRangePlan(new Request(`http://localhost${rawUrl}`, { method: req.method, headers }), stats.size, responseHeaders);
  if (plan.kind === "none") return false;
  const acceptRaw = req.headers["accept-encoding"];
  const acceptEncoding = typeof acceptRaw === "string" ? acceptRaw : undefined;
  saved.set(req, { range, ifRange, hasIfRange: req.headers["if-range"] !== undefined, acceptEncoding, hasAcceptEncoding: acceptRaw !== undefined });
  if (plan.kind === "unsatisfiable") {
    // send answers a matching If-None-Match with 304 before it checks the Range.
    if (req.headers["if-none-match"] === responseHeaders.get("etag")) return false;
    const answer = staticRange.rangeNotSatisfiableAnswer(stats.size, responseHeaders, "dev");
    for (const [key, value] of answer.headers) res.setHeader(key, value);
    res.writeHead(answer.status, answer.statusText);
    res.end(answer.body);
    return true;
  }
  // Next.js's static files are never compressed: sirv must serve the identity file the Range applies to.
  req.headers["accept-encoding"] = "identity";
  if (plan.kind === "partial") req.headers.range = `bytes=${plan.start}-${plan.end}`;
  else delete req.headers.range;
  return false;
}

export function staticHeadersDev(base: string): Plugin {
  let publicDir = "";
  return {
    name: "next-to-start:static-headers-dev",
    apply: "serve",
    // Ahead of Vite's and Nitro's own public-file middleware, which can serve a hidden file before the wrapper below.
    enforce: "pre",
    config(config) {
      if (config.publicDir === false || config.publicDir === "") return;
      publicDir = resolve(config.root ?? ".", config.publicDir ?? "public");
    },
    // The Nitro dev handler receives the public directory too, so it can refuse hidden public files it serves itself.
    configEnvironment(name, config) {
      if (name !== "nitro" || !publicDir) return undefined;
      return { define: { ...config.define, "process.env.NEXT_TO_START_DEV_PUBLIC_DIR": JSON.stringify(publicDir) } };
    },
    async configureServer(server) {
      const configuredPublicDir = server.config.publicDir;
      const dir = publicDir || (configuredPublicDir ? resolve(server.config.root, configuredPublicDir) : "");
      if (dir) server.middlewares.use((req, res, next) => {
        if ((req.method === "GET" || req.method === "HEAD") && req.url) {
          const pathname = req.url.split(/[?#]/, 1)[0] ?? "";
          if (hiddenPublicFile(dir, base, pathname) || hiddenViaViteRoute(dir, base, pathname)) {
            res.statusCode = devHiddenPublicFileStatus;
            res.setHeader("cache-control", "no-store");
            res.end();
            return;
          }
        }
        next();
      });
      const bake = server.config.plugins.find((plugin) => plugin.name === "next-to-start:next-config-at-build");
      const load = (bake?.api as { config?: () => Promise<NextConfig> } | undefined)?.config;
      const rules = load ? ((await (await load()).headers?.()) ?? []) : [];
      const config: NextConfig = { ...(base ? { basePath: base } : {}) };
      // After Vite's own middlewares are in place: its public-file one, wrapped where it stands.
      return () => {
        const layer = (server.middlewares.stack as { handle: Middleware }[]).find(({ handle }) => handle.name === "viteServePublicMiddleware");
        if (!layer) {
          if (rules.length || dir)
            server.config.logger.warn("[next-to-start] vite dev's public-file middleware wasn't found: public files get no next.config headers() or hidden-file refusal in dev");
          return;
        }
        const original = layer.handle;
        const saved = new WeakMap<IncomingMessage, SavedRange>();
        const handle = withPublicHeaders((req, res, next) => {
          if (preparePublicRange(dir, req, res, saved)) return;
          original(req, res, (error) => {
            // An unanswered request keeps its original headers for the next handler.
            const previous = saved.get(req);
            if (previous) {
              req.headers.range = previous.range;
              if (previous.hasIfRange) req.headers["if-range"] = previous.ifRange ?? "";
              else delete req.headers["if-range"];
              if (previous.hasAcceptEncoding) req.headers["accept-encoding"] = previous.acceptEncoding ?? "";
              else delete req.headers["accept-encoding"];
            }
            next(error);
          });
        }, (req) => {
          // The URL as the browser sent it: Vite's base middleware has taken the base off req.url by now.
          const url = new URL((req as { originalUrl?: string }).originalUrl ?? req.url ?? "/", "http://localhost");
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === "string") headers.set(key, value);
            else if (Array.isArray(value)) for (const item of value) headers.append(key, item);
          }
          // Range matching sees the request's own Range/If-Range/Accept-Encoding, not the ones rewritten for sirv.
          const originalRange = saved.get(req);
          if (originalRange) {
            if (originalRange.range !== undefined) headers.set("range", originalRange.range);
            if (originalRange.hasIfRange) headers.set("if-range", originalRange.ifRange ?? "");
            if (originalRange.hasAcceptEncoding) headers.set("accept-encoding", originalRange.acceptEncoding ?? "");
            else headers.delete("accept-encoding");
          }
          return staticFileHeadersFrom(rules, new Request(url, { method: req.method ?? "GET", headers }), config);
        }, (error) => {
          if (error instanceof HeaderRuleError) reportHeaderRule(error);
          else server.config.logger.error(`[next-to-start] next.config headers() for a public file failed (${error instanceof Error ? error.name : "error"}): answered 500`);
        });
        // Vite dev serves public files itself; a hidden file is never answered (Next.js refuses it).
        layer.handle = function nextToStartPublicDotFiles(req, res, next) {
          if (dir && (req.method === "GET" || req.method === "HEAD")) {
            const url = new URL((req as { originalUrl?: string }).originalUrl ?? req.url ?? "/", "http://localhost");
            if (hiddenPublicFile(dir, base, url.pathname)) {
              res.statusCode = devHiddenPublicFileStatus;
              res.setHeader("cache-control", "no-store");
              res.end();
              return;
            }
          }
          return handle(req, res, next);
        };
      };
    },
  };
}


// Nitro's Vite integration handles non-asset public URLs in its development
// app, before they get to the Vite public middleware above. Add a range-only
// handler immediately ahead of that public mount, after any existing dev
// handlers. Leave any unproved precedence or app-level request rules alone.
export function installDevPublicRange(nitro: Nitro, expectedDir: string, config: NextConfig) {
  const options = nitro.options;
  if (!options.dev || "headers" in config || "redirects" in config || "rewrites" in config ||
      Object.keys(options.devProxy ?? {}).length || options.devHandlers.length ||
      Object.keys(options.routeRules ?? {}).length) return;
  const [mount] = options.publicAssets;
  if (!mount || (mount.baseURL && mount.baseURL !== "/")) return;
  const base = config.basePath ?? "";
  if ((options.baseURL || "/").replace(/\/$/, "") !== base) return;
  // macOS commonly puts the app under /var (an alias for /private/var).
  // Canonicalize the ancestors once, but don't follow a symlink at the public
  // root itself or any path served below it.
  let publicRoot: string;
  try {
    if (!lstatSync(expectedDir).isDirectory() || !lstatSync(mount.dir).isDirectory()) return;
    publicRoot = realpathSync(expectedDir);
    if (realpathSync(mount.dir) !== publicRoot) return;
  } catch { return; }
  const serve = staticMiddleware({ dir: publicRoot, maxAge: 0, compress: false, encodings: false, ranges: false });
  const missing = new Response(null, { status: 404 });
  options.devHandlers.push({
    // Nitro requires a route in its types; the empty route registers unscoped middleware.
    route: "",
    middleware: true,
    async handler(event: { req: Request }): Promise<Response | undefined> {
      const original = event.req;
      if ((original.method !== "GET" && original.method !== "HEAD") || !staticRange.isByteRangeRequest(original)) return;
      const url = new URL(original.url);
      if (url.search || hiddenPublicPath(url.pathname) || !extname(url.pathname)) return;
      const candidate = devPublicPath(publicRoot, base, url.pathname);
      if (!candidate || candidate === "noncanonical" || candidate.path !== candidate.file) return;
      const local = url.pathname.slice(base.length);
      // Do not run before Nitro/Vite internal underscore namespaces.
      if (!/^\/(?:[A-Za-z0-9-][\w.-]*\/)*[A-Za-z0-9-][\w.-]*$/.test(local)) return;
      const file = resolve(publicRoot, `.${local}`);
      try {
        if (realpathSync(file) !== file || !statSync(file).isFile()) return;
      } catch { return; }
      url.pathname = local;
      const headers = new Headers(original.headers);
      headers.delete("accept-encoding");
      const identity = new Request(url, { method: original.method, headers, signal: original.signal });
      const response = await serve(identity, () => missing);
      return response === missing ? undefined : staticRange.withNextRange(original, response, "dev");
    },
  });
}
