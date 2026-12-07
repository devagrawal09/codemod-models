import type { SgNode } from "codemod/ast-grep";
import { findAdapters } from "./adapters.ts";
import * as app from "./app.ts";
import { apiOf, findApiCalls, isApi } from "./bindings.ts";
import * as client from "./client.ts";
import * as context from "./context.ts";
import * as edits from "./edits.ts";
import { security } from "./security.ts";
import { checkMajor } from "./version.ts";

export type { Adapter } from "./adapters.ts";
export { ADAPTERS } from "./adapters.ts";
export type { App, ErrorHandler, Middleware, Mount, Route, TableEntry } from "./app.ts";
export { METHODS } from "./app.ts";
export { mergePath } from "./bindings.ts";
export { MODULE_OF } from "./modules.ts";
export type { ApiRef } from "./bindings.ts";
export type { Client, ClientCall } from "./client.ts";
export type { ContextUse, Handler, HttpException, Response, Validator } from "./context.ts";
export type { Change } from "./edits.ts";

export interface HonoOptions {
  /** Check that each file's package.json declares Hono 4 before reading it. Default true. */
  checkVersion?: boolean;
}

const OPTIONS = new Set(["checkVersion"]);

/**
 * The Hono 4 model. Call it inside a step and take what you need:
 *
 * ```ts
 * const { findApps, routeTable } = hono();
 * for (const app of findApps(root)) routeTable(app).map((r) => `${r.methods} ${r.paths}`);
 * ```
 *
 * Recognizes Hono through its named imports (aliased or namespace too).
 *
 * Each helper throws, naming the file and its declared range, when the file's
 * package.json doesn't declare Hono 4, unless `checkVersion` is false.
 */
export function hono(options: HonoOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTIONS.has(key)) throw new Error(`hono(): unknown option \`${key}\``);
  }
  const check = options.checkVersion !== false;
  /** `fn`, checking the file of its first argument (a node, or a record's `node`) first. */
  const checked =
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A): R => {
      const first = args[0] as SgNode | { node: SgNode } | null | undefined;
      if (check && first) checkMajor("getRoot" in first ? first : first.node);
      return fn(...args);
    };

  return {
    apiOf: checked(apiOf),
    isApi: checked(isApi),
    findApiCalls: checked(findApiCalls),

    /** `new Hono()` apps, with their name, export, base path, `Env` type and options. */
    findApps: checked(app.findApps),
    /** The app an expression evaluates to (a name, a chain on it, an imported app), across files, or null. */
    appOf: checked(app.appOf),
    /** Routes (`get`...`patch`, `all`, `on`), with methods, paths (reused from the last call when it has none), base path, full paths and handlers. */
    findRoutes: checked(app.findRoutes),
    /** `use()` calls, with their path (`*` by default) and handlers. */
    findMiddleware: checked(app.findMiddleware),
    /** `route()` (a sub-app, resolved across files) and `mount()` (another framework's fetch) calls. */
    findMounts: checked(app.findMounts),
    /** `onError()` and `notFound()` calls. */
    findErrorHandlers: checked(app.findErrorHandlers),
    /** Every route and middleware an app serves, through its mounts in any file, with full paths. */
    routeTable: checked(app.routeTable),
    /** App → mounted apps, as a lookup for `crawl()`. */
    mountsLookup: (apps: Iterable<app.App | SgNode>) => {
      const list = [...apps];
      if (check) for (const a of list) checkMajor("getRoot" in a ? a : a.node);
      return app.mountsLookup(list);
    },

    /** Functions Hono calls with a Context: route handlers, middleware, `onError`, `notFound`, factory and validator functions, functions typed `Context`. */
    findHandlers: checked(context.findHandlers),
    /** The handler a function is, or null. */
    handlerOf: checked(context.handlerOf),
    /** The innermost handler around a node, or null. */
    contextOf: checked(context.contextOf),
    /** Uses of a handler's context: `c.json(...)`, `c.req.param("id")`, `c.var.user`, `c` passed on. */
    findContextUses: checked(context.findContextUses),
    /** Responses through the context (`c.json`, `c.redirect`...) and `hono/streaming`, with their status. */
    findResponses: checked(context.findResponses),
    /** `validator(target, fn)` calls. */
    findValidators: checked(context.findValidators),
    /** `new HTTPException(status, options)`. */
    findHttpExceptions: checked(context.findHttpExceptions),

    /** `hc<AppType>()` clients, with the app their type names. */
    findClients: checked(client.findClients),
    /** Requests through clients (`client.posts[":id"].$get()`), with method and path. */
    findClientCalls: checked(client.findClientCalls),
    /** The route a client call reaches in its app's route table, or null. */
    routeOf: checked(client.routeOf),

    /** Platform `handle()` calls, `export default app` and `app.fetch` passed on. */
    findAdapters: checked(findAdapters),

    /**
     * What the security models need: untrusted inputs, entry points with the middleware before each,
     * the guards Hono's own modules ship, and the shape of a hand-written guard. It never checks the
     * declared version: an audit reads what is there.
     */
    security,

    /** Change a route's, `use()`'s or `route()`'s path. */
    setPath: checked(edits.setPath),
    /** Remove a route, `use()` or `route()` call. */
    removeRoute: checked(edits.removeRoute),
    /** Add a route after the app's last call. */
    addRoute: checked(edits.addRoute),
    /** Add middleware that runs before the app's routes. */
    addMiddleware: checked(edits.addMiddleware),
    /** Mount an app another module exports, importing it. */
    addMount: checked(edits.addMount),
  };
}

export default hono;
