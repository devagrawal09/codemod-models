import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { tanstackRouter } from "@codemod-models/tanstack-router-1";
import { contains, findStartProjects, type ProjectOptions, type StartApis, type StartProject } from "./project.ts";
import { findEnvironmentFns, findMiddlewares, findServerFnCalls, findServerFns, findServerRoutes, serverFnOf, type Middleware, type ServerFn, type ServerRoute } from "./read.ts";
import { nitroServer } from "./docker.ts";
import * as nextCompat from "./next-compat/index.ts";
import { addServerFn, addServerRoute, migrateServerRoute, migrateValidator, type AddServerFnOptions, type AddServerRouteOptions } from "./write.ts";

export { eraOf, apisOf } from "./project.ts";
export type { StartProject, StartApis, StartEntries, Era, Adapter } from "./project.ts";
export type { ServerFn, ServerFnCall, Middleware, EnvironmentFn, ServerRoute, ServerRouteMethod } from "./read.ts";
export type { AddServerFnOptions, AddServerRouteOptions } from "./write.ts";
export { NITRO_OUTPUT, NITRO_SERVER } from "./docker.ts";
export type { AppCode, BuildSetup, CatalogRaise, DependencySwap, NextApp, NextReader, StandInOptions, Written } from "./next-compat/index.ts";

export interface TanstackStartOptions extends ProjectOptions {
  /** The package directory to work in when the target has several Start apps. */
  project?: string;
}

const KNOWN = new Set(["checkVersion", "project"]);
/** What a node outside any Start app is read as: the current Start. */
const CURRENT: StartApis = { serverRoutes: "server.handlers", validator: "validator", middlewareDefault: "request" };

/**
 * The TanStack Start model. Call it inside a step (a `forEachFile` callback
 * or a function step); it finds every package that declares a Start adapter,
 * its version and era, its source directory and entries, and its router
 * options.
 */
export function tanstackStart(options: TanstackStartOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!KNOWN.has(key)) throw new Error(`tanstackStart(): unknown option '${key}' (known: ${[...KNOWN].join(", ")})`);
  }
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
    if (projects.length === 0) throw new Error("tanstackStart(): no package in the target declares @tanstack/react-start, solid-start, vue-start or start");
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
    /** The TanStack Router model with this app's router options (routes, links, add/move/remove routes). */
    router: (opts: { project?: string } = {}) => {
      const p = target(opts.project);
      return tanstackRouter({ config: p.routerConfig, project: p.dir, checkVersion: options.checkVersion });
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
    /** Another framework's server recipes in a Dockerfile, as edits that copy and start Nitro's `.output` instead. */
    nitroServer,
    /**
     * Writers that move a Next.js app router app onto Start as it is: every page, layout, server
     * action and next/* import keeps working, through stand-in modules written into the app. Each
     * returns changes for `commitChanges()` and commits nothing. The ones that read the Next.js app
     * take the Next.js model as their reader: `fileRoutes(next(), app, plan, fonts)`.
     */
    nextCompat: {
      writtenDirs: nextCompat.writtenDirs,
      fileRoutes: nextCompat.fileRoutes,
      standIns: nextCompat.standIns,
      appCode: nextCompat.appCode,
      routerTests: nextCompat.routerTests,
      buildSetup: nextCompat.buildSetup,
      typeAndTestSetup: nextCompat.typeAndTestSetup,
      packageScripts: nextCompat.packageScripts,
      dependencySwap: nextCompat.dependencySwap,
    },
  };
}
