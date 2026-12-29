import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { tanstackRouter } from "@codemod-models/tanstack-router-1";
import { contains, findStartProjects, type ProjectOptions, type StartApis, type StartProject } from "./project.ts";
import { findEnvironmentFns, findMiddlewares, findServerFnCalls, findServerFns, findServerRoutes, serverFnOf, type Middleware, type ServerFn, type ServerRoute } from "./read.ts";
import { nitroServer } from "./docker.ts";
import { apisFor, serverFnExpression, serverHandlersOption, vitePlugins } from "./code.ts";
import { addServerFn, addServerRoute, migrateServerRoute, migrateValidator, type AddServerFnOptions, type AddServerRouteOptions } from "./write.ts";

export { eraOf, apisOf } from "./project.ts";
export type { StartProject, StartApis, StartEntries, Era } from "./project.ts";
export { isStartModule, isStartPackage } from "./adapter.ts";
export type { StartAdapter } from "./adapter.ts";
export type { ServerFn, ServerFnCall, Middleware, EnvironmentFn, ServerRoute, ServerRouteMethod } from "./read.ts";
export type { AddServerFnOptions, AddServerRouteOptions } from "./write.ts";
export { NITRO_OUTPUT, NITRO_SERVER } from "./docker.ts";
export type { ServerFnCode, VitePlugins } from "./code.ts";
export { apisFor, serverFnExpression, serverHandlersOption, vitePlugins } from "./code.ts";

export interface TanstackStartOptions extends ProjectOptions {
  /** The package directory to work in when the target has several Start apps. */
  project?: string;
}

const KNOWN = new Set(["adapters", "checkVersion", "project"]);
/** What a node outside any Start app is read as: the current Start. */
const CURRENT: StartApis = { serverRoutes: "server.handlers", validator: "validator", middlewareDefault: "request" };

/**
 * The TanStack Start model: server functions, middleware, server routes, the app's config and
 * entries and Start's API changes across versions, which are the same in every UI library. Call
 * it inside a step (a `forEachFile` callback or a function step) with the adapters to look for;
 * it finds every package that declares one of them, its version and era, its source directory
 * and entries, and its router options. An adapter model calls it with its own adapter.
 */
export function tanstackStart(options: TanstackStartOptions) {
  for (const key of Object.keys(options ?? {})) {
    if (!KNOWN.has(key)) throw new Error(`tanstackStart(): unknown option '${key}' (known: ${[...KNOWN].join(", ")})`);
  }
  if (!options?.adapters?.length) {
    throw new Error("tanstackStart(): pass { adapters }, or call the adapter model of the app's UI library, which does");
  }
  const packages = options.adapters.flatMap((adapter) => [adapter.packageName, ...adapter.earlierPackageNames]).join(", ");
  const all = findStartProjects(options);
  const projects = options.project !== undefined ? all.filter((p) => p.dir === options.project) : all;
  if (options.project !== undefined && projects.length === 0) {
    throw new Error(`tanstackStart({ project: '${options.project}' }): no package there declares a TanStack Start adapter`);
  }

  const target = (project?: string): StartProject => {
    if (project !== undefined) {
      const found = projects.find((p) => p.dir === project);
      if (!found) throw new Error(`tanstackStart(): no Start app at '${project}'`);
      return found;
    }
    if (projects.length === 1) return projects[0]!;
    if (projects.length === 0) throw new Error(`tanstackStart(): no package in the target declares ${packages}`);
    throw new Error(`tanstackStart(): ${projects.length} Start apps (${projects.map((p) => p.dir).join(", ")}); pass { project } to pick one`);
  };
  const projectOf = (node: SgNode): StartProject | null => {
    const file = node.getRoot().relativeFilename();
    return projects.find((p) => contains(p.dir, file)) ?? null;
  };
  const owning = (node: SgNode, what: string): StartProject => {
    const found = projectOf(node);
    if (!found) throw new Error(`${what}: ${node.getRoot().relativeFilename()} isn't in a Start app`);
    return found;
  };

  return {
    /** The Start apps in the target. JSON, so a step can return it for `generateRouteTrees()`. */
    projects,
    /** The Start app a node's file belongs to, or null. */
    projectOf,
    /** The one app to work on: the only one, or the one at `project`. */
    project: target,
    /** The core TanStack Router model with this app's router options (routes, loaders, add/move/remove routes). */
    router: (opts: { project?: string } = {}) => {
      const p = target(opts.project);
      return tanstackRouter({ adapters: [p.adapter.router], config: p.routerConfig, project: p.dir, checkVersion: options.checkVersion });
    },
    findServerFns,
    serverFnOf,
    findServerFnCalls,
    findMiddlewares: (node: SgNode): Middleware[] => findMiddlewares(node, projectOf(node)?.apis ?? CURRENT),
    findEnvironmentFns,
    findServerRoutes,
    /** Renames `.inputValidator()`/`.validator()` to the one the app's Start version takes (or `to`). */
    migrateValidator: (fn: ServerFn | Middleware, opts: { to?: StartApis["validator"] } = {}): CommitChange[] =>
      migrateValidator(fn, opts.to ?? owning(fn.node, "migrateValidator()").apis.validator),
    /** Moves a `createServerFileRoute` or `createAPIFileRoute` server route into `createFileRoute({ server: { handlers } })`. */
    migrateServerRoute: (route: ServerRoute): CommitChange[] => migrateServerRoute(route, owning(route.node, "migrateServerRoute()")),
    addServerRoute: (routePath: string, handlers: Record<string, string>, opts: AddServerRouteOptions & { project?: string } = {}): CommitChange[] =>
      addServerRoute(target(opts.project), routePath, handlers, opts),
    addServerFn: (root: SgNode, name: string, opts: AddServerFnOptions): CommitChange[] => addServerFn(root, owning(root, "addServerFn()"), name, opts),
    /** Server recipes in a Dockerfile (`ServerRecipe` of the Docker model), as edits that copy and start Nitro's `.output` instead. */
    nitroServer,
    /** The API names a version of a Start package takes (`apisFor("1.170.0", packageName).validator`), before any app declares it. */
    apisFor,
    /** `createServerFn({ method }).validator(...).handler(...)` as text, with the validator method `apis` names. */
    serverFnExpression,
    /** The value of a file route's `server` option: `{ handlers: { GET: ..., POST: ... } }`. */
    serverHandlersOption,
    /** The import and plugin call vite.config needs for a Start package. */
    vitePlugins,
  };
}
