import type { SgNode } from "codemod/ast-grep";
import * as app from "./app.ts";
import * as edits from "./edits.ts";
import * as handlers from "./handlers.ts";
import { security } from "./security.ts";
import { findServers } from "./servers.ts";
import { checkMajor } from "./version.ts";

export type { App, Middleware, Mount, Param, Route, Setting, TableEntry } from "./app.ts";
export { METHODS } from "./app.ts";
export type { ApiRef } from "./bindings.ts";
export type { Change } from "./edits.ts";
export type { Handler, RequestUse, Response } from "./handlers.ts";
export type { PathToken } from "./paths.ts";
export type { PathKey, PathRegExpOptions } from "./regexp.ts";
export { pathRegExp } from "./regexp.ts";
export { isPlainPath, joinPath, parsePath, pathParams } from "./paths.ts";
export type { Server } from "./servers.ts";

export interface ExpressOptions {
  /** Check that each file's package.json declares Express 4 before reading it. Default true. */
  checkVersion?: boolean;
  /**
   * Also read registrations on receivers the model can't trace to `express()`
   * or `Router()`, such as an untyped parameter (`module.exports = (app) =>
   * { app.get("/", (req, res) => ...) }`, `args.app.get(...)`), when the call
   * has a registration's shape: a path and a `(req, res)` handler, a
   * middleware for `use()`. Their `appNode` is null. Default false.
   */
  inferApps?: boolean;
}

const OPTIONS = new Set(["checkVersion", "inferApps"]);

/**
 * The Express 4 model. Call it inside a step and take what you need:
 *
 * ```ts
 * const { findApps, routeTable } = express();
 * for (const app of findApps(root)) routeTable(app).map((r) => `${r.methods} ${r.paths}`);
 * ```
 *
 * Recognizes Express through `require("express")` and imports of it
 * (default, namespace, named, aliased or destructured).
 *
 * Each helper throws, naming the file and its declared range, when the file's
 * package.json doesn't declare Express 4, unless `checkVersion` is false.
 */
export function express(options: ExpressOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTIONS.has(key)) throw new Error(`express(): unknown option \`${key}\``);
  }
  const check = options.checkVersion !== false;
  /** `fn`, checking the file of its first argument (a node, or a record's `node`) first. */
  const checked =
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A): R => {
      const first = args[0] as SgNode | { node: SgNode } | null | undefined;
      if (check && first) checkMajor("getRoot" in first ? first : first.node);
      app.setInferApps(options.inferApps === true);
      return fn(...args);
    };

  return {
    /** The Express export a node names (`express`, `Router`, `json`...), through imports and `require()`, or null. */
    apiOf: checked(app.apiOf),
    /** Whether a node names one of these Express exports. */
    isApi: checked(app.isApi),

    /** `express()` apps and `Router()`s, with their name, export and options. */
    findApps: checked(app.findApps),
    /** The app or router an expression evaluates to (a name, a chain on it, a required or imported module), across files, or null. */
    appOf: checked(app.appOf),
    /** Routes on apps, routers and `route(path)`, with method, paths and handlers; `app.get(name)` reads a setting and is not one. */
    findRoutes: checked(app.findRoutes),
    /** `use()` calls, with their path (`/` by default) and middleware functions. */
    findMiddleware: checked(app.findMiddleware),
    /** Apps and routers mounted with `use()`, resolved across files. */
    findMounts: checked(app.findMounts),
    /** `param()` calls, with their names and the deprecated `:name` and `param(fn)` forms marked. */
    findParams: checked(app.findParams),
    /** `set`, `get(name)`, `enable`, `disable`, `enabled`, `disabled` and `engine` calls. */
    findSettings: checked(app.findSettings),
    /** Every route and middleware an app or router serves, through mounts in any file, in registration order, with full paths. */
    routeTable: checked(app.routeTable),
    /** `listen()` calls and `createServer(app)`. */
    findServers: checked(findServers),

    /** Functions Express calls with req and res: route handlers, middleware, error handlers, param callbacks, functions typed with its Request and Response. */
    findHandlers: checked(handlers.findHandlers),
    /** A function as a handler of a kind, for a registration found in an earlier step. */
    asHandler: checked(handlers.asHandler),
    /** The handler a function is, or null. */
    handlerOf: checked(handlers.handlerOf),
    /** The innermost handler around a node, or null. */
    contextOf: checked(handlers.contextOf),
    /** The function a handler argument evaluates to, in any workspace file. */
    handlerFunction: checked(handlers.handlerFunction),
    /** Uses of a handler's `req`: members, keyed reads (`req.params.id`), calls, writes. */
    findRequestUses: checked(handlers.findRequestUses),
    /** Calls through a handler's `res`, with status and the deprecated argument orders read. */
    findResponses: checked(handlers.findResponses),
    /** Whether a redirect target is `"back"`. */
    isBack: handlers.isBack,

    /**
     * What the security models need: untrusted inputs, entry points with the middleware before each,
     * Express's own file and redirect responses, and the shape of a hand-written guard. It never
     * checks the declared version: an audit reads what is there.
     */
    security: () => security({ inferApps: options.inferApps === true }),

    /** Change a route's, `use()`'s or mount's path. */
    setPath: checked(edits.setPath),
    /** Remove a route, `use()` or mount. */
    removeRoute: checked(edits.removeRoute),
    /** Add a route after the app's last registration. */
    addRoute: checked(edits.addRoute),
    /** Add middleware right after the app is created. */
    addMiddleware: checked(edits.addMiddleware),
    /** Mount a router from another module, requiring or importing it. */
    addMount: checked(edits.addMount),
    /** Whether a file loads modules with `require()`. */
    isCommonJs: edits.isCommonJs,
    /** A local name for a module's export, adding a `require()` or an import. */
    ensureModule: checked(edits.ensureModule),
  };
}

export default express;
