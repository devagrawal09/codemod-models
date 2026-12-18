// next.config's headers() on the public files `vite dev` serves itself, for an app without proxy.ts (with one,
// static-proxy-dev.ts sends public files to the server, which adds them). Written by the Next.js to TanStack
// Start codemod. Headers only, decided by who answers: Vite's own public-file middleware (viteServePublicMiddleware)
// is wrapped, and a response gets the headers only when that middleware writes its head itself, before passing the
// request on; they're worked out then, never before Vite's middleware runs. It passes on everything that isn't a public file, import and ?url requests included, so modules, /@fs/
// and the app's own answers are never touched. With no headers() rules nothing is wrapped and nothing is checked.
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from "node:http";
import type { Plugin } from "vite";
// @ts-ignore Native Node needs the extension even when the app's tsconfig disallows it.
import * as request from "./next/request.ts";

const { HeaderRuleError, mergeVary, reportHeaderRule, staticFileHeadersFrom, STATIC_FILE_HEADERS, STATIC_FILE_ONLY_HEADERS } = request;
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
    if (given && name !== undefined) delete given[name];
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
        applyToHead(res, given, headersFor(req));
      } catch (error) {
        onError(error);
        // A 500 instead, and whatever the file server writes after this goes nowhere.
        for (const name of res.getHeaderNames()) res.removeHeader(name);
        const result = (writeHead as (status: number, ...rest: unknown[]) => ServerResponse).call(this, 500, { "content-length": "0", "cache-control": "no-store" });
        const end = res.end.bind(res);
        res.write = (() => true) as typeof res.write;
        res.end = ((..._args: unknown[]) => end()) as typeof res.end;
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

export function staticHeadersDev(base: string): Plugin {
  return {
    name: "next-to-start:static-headers-dev",
    apply: "serve",
    async configureServer(server) {
      const bake = server.config.plugins.find((plugin) => plugin.name === "next-to-start:next-config-at-build");
      const load = (bake?.api as { config?: () => Promise<NextConfig> } | undefined)?.config;
      const rules = load ? ((await (await load()).headers?.()) ?? []) : [];
      if (rules.length === 0) return;
      const config: NextConfig = { ...(base ? { basePath: base } : {}) };
      // After Vite's own middlewares are in place: its public-file one, wrapped where it stands.
      return () => {
        const layer = (server.middlewares.stack as { handle: Middleware }[]).find(({ handle }) => handle.name === "viteServePublicMiddleware");
        if (!layer) {
          server.config.logger.warn("[next-to-start] vite dev's public-file middleware wasn't found: public files get no next.config headers() in dev");
          return;
        }
        layer.handle = withPublicHeaders(layer.handle, (req) => {
          // The URL as the browser sent it: Vite's base middleware has taken the base off req.url by now.
          const url = new URL((req as { originalUrl?: string }).originalUrl ?? req.url ?? "/", "http://localhost");
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === "string") headers.set(key, value);
            else if (Array.isArray(value)) for (const item of value) headers.append(key, item);
          }
          return staticFileHeadersFrom(rules, new Request(url, { method: req.method ?? "GET", headers }), config);
        }, (error) => {
          if (error instanceof HeaderRuleError) reportHeaderRule(error);
          else server.config.logger.error(`[next-to-start] next.config headers() for a public file failed (${error instanceof Error ? error.name : "error"}): answered 500`);
        });
      };
    },
  };
}
