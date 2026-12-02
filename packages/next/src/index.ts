// @jssg-models/next: what a Next.js app is made of, for jssg codemods.
import type { SgNode } from "codemod/ast-grep";
import * as config from "./config.ts";
import * as edits from "./edits.ts";
import { nextEntryPointRules } from "./entries.ts";
import * as project from "./project.ts";
import * as read from "./read.ts";
import { fileOf, findNextImports, isNextApi, nextImportOf } from "./syntax.ts";

export type { NextConfig, ConfigOption } from "./config.ts";
export type { Change } from "./edits.ts";
export type { Router, Segment, SegmentKind, RouteFileKind, AppFileKind, PagesFileKind } from "./paths.ts";
export type { Major, NextApp, NextOptions } from "./project.ts";
export type {
  DataFetching,
  DataFetchingKind,
  HttpMethod,
  Middleware,
  MetadataKind,
  Navigation,
  NavigationKind,
  RequestApi,
  RequestApiUse,
  Route,
  RouteHandler,
  SegmentConfig,
  SegmentConfigKey,
  ServerAction,
} from "./read.ts";
export type { NextImport } from "./syntax.ts";
export { SUPPORTED_MAJORS } from "./project.ts";
export { appPathForPagesFile, movedHref, parseSegment, routeForHref, routeMatches, urlPath } from "./paths.ts";

const OPTION_KEYS = new Set(["version"]);

/**
 * The Next.js model: read helpers and edit helpers for the Next.js app a
 * file is in. The major (15 or 16) comes from the app's package.json and
 * lockfile; `next({ version: 16 })` forces one.
 *
 * ```ts
 * import { next } from "@jssg-models/next";
 *
 * const { routeOf, findRequestApis, awaitRequestApis } = next();
 * const route = routeOf(root);
 * if (route?.kind === "page") commitChanges(awaitRequestApis(root));
 * ```
 */
export function next(options: project.NextOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.has(key)) throw new Error(`next(): unknown option ${key}; it takes { version }`);
  }
  if (options.version !== undefined && !(project.SUPPORTED_MAJORS as readonly number[]).includes(options.version)) {
    throw new Error(`next(): version ${options.version} is not covered; this model knows Next.js ${project.SUPPORTED_MAJORS.join(" and ")}`);
  }
  const o = options;
  return {
    // The app
    /** The Next.js app a file belongs to: its major, routers' directories, config file. */
    appOf: (node: SgNode | string) => project.appOf(typeof node === "string" ? node : fileOf(node), o),
    /** Every Next.js app in the target. */
    findApps: () => project.findApps(o),
    /** What changes between 15 and 16, for the app's major. */
    majorOf: (node: SgNode | string) => project.MAJORS[project.appOf(typeof node === "string" ? node : fileOf(node), o).major],

    // Routes
    routeOf: (node: SgNode | string) => read.routeOf(node, o),
    findRoutes: (node?: SgNode | string, opts: { kinds?: readonly read.Route["kind"][] } = {}) => read.findRoutes(node, { ...o, ...opts }),
    layoutsOf: read.layoutsOf,
    segmentFilesOf: read.segmentFilesOf,
    routeForLink: read.routeForLink,

    // Modules
    findNextImports,
    nextImportOf,
    isNextApi,
    isClientModule: read.isClientModule,
    isServerActionModule: read.isServerActionModule,
    findServerActions: read.findServerActions,
    findCachedFunctions: read.findCachedFunctions,
    findRouteHandlers: read.findRouteHandlers,
    componentOf: read.componentOf,
    findDataFetching: read.findDataFetching,
    findMetadata: read.findMetadata,
    findSegmentConfig: read.findSegmentConfig,
    findRequestApis: read.findRequestApis,
    findNavigations: read.findNavigations,
    middlewareOf: (node: SgNode | string) => read.middlewareOf(node, o),
    entryPointRules: () => nextEntryPointRules(o),

    // Config
    configOf: (node: SgNode | string) => config.configOf(node, o),
    findConfigOptions: config.findConfigOptions,
    configOptionOf: config.configOptionOf,
    configRoutesOf: config.configRoutesOf,

    // Edits: each returns changes for commitChanges(), and commits nothing.
    moveRoute: (node: SgNode | string, from: string, to: string) => edits.moveRoute(node, from, to, o),
    movePagesRouteToApp: (node: SgNode) => edits.movePagesRouteToApp(node, o),
    pagesRouteBlockers: edits.pagesRouteBlockers,
    canMovePagesRouteToApp: (node: SgNode) => edits.pagesRouteBlockers(node).length === 0,
    awaitRequestApis: edits.awaitRequestApis,
    migrateMiddlewareToProxy: (node: SgNode | string) => edits.migrateMiddlewareToProxy(node, o),
    replaceNextImport: edits.replaceNextImport,
    addDirective: edits.addDirective,
    setSegmentConfig: edits.setSegmentConfig,
    setConfigOption: config.setConfigOption,
    removeConfigOption: config.removeConfigOption,
    renameConfigOption: config.renameConfigOption,
  };
}

export type NextModel = ReturnType<typeof next>;
