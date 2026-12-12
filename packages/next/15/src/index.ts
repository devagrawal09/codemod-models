// @codemod-models/next-15: what a Next.js 15 app is made of, for jssg codemods.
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
export type { BoundaryKind, NextApp, NextOptions } from "./project.ts";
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
  RouteProps,
  SegmentConfig,
  SegmentConfigKey,
  ServerAction,
} from "./read.ts";
export type { NextImport } from "./syntax.ts";
export { MAJOR } from "./project.ts";
export { appPathForPagesFile, movedHref, parseSegment, routeForHref, routeMatches, urlPath } from "./paths.ts";

const OPTION_KEYS = new Set(["checkVersion"]);

/**
 * The Next.js 15 model: read helpers and edit helpers for the Next.js app a
 * file is in. A helper that resolves a file's app throws when the app's
 * package.json and lockfile put it on another major, naming the file and
 * the declared range; `next({ checkVersion: false })` skips that check.
 *
 * ```ts
 * import { next } from "@codemod-models/next-15";
 *
 * const { routeOf, awaitRequestApis } = next();
 * const route = routeOf(root);
 * if (route?.kind === "page") commitChanges(awaitRequestApis(root));
 * ```
 */
export function next(options: project.NextOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.has(key)) throw new Error(`next(): unknown option ${key}; it takes { checkVersion }`);
  }
  const o: project.NextOptions = { checkVersion: options.checkVersion };
  const path = (node: SgNode | string) => (typeof node === "string" ? node : fileOf(node));
  return {
    // The app
    /** The Next.js app a file belongs to: its version, routers' directories, config file. */
    appOf: (node: SgNode | string) => project.appOf(path(node), o),
    /** Every Next.js 15 app in the target (every app, with `checkVersion: false`). */
    findApps: () => project.findApps(o),

    // Routes
    routeOf: (node: SgNode | string) => read.routeOf(node, o),
    findRoutes: (node?: SgNode | string, opts: { kinds?: readonly read.Route["kind"][] } = {}) => read.findRoutes(node, { ...o, ...opts }),
    layoutsOf: (route: read.Route) => read.layoutsOf(route, o),
    segmentFilesOf: (route: read.Route, kind?: read.Route["kind"]) => read.segmentFilesOf(route, kind, o),
    routeForLink: (node: SgNode, href: string) => read.routeForLink(node, href, o),

    // Modules
    findNextImports,
    nextImportOf,
    isNextApi,
    isClientModule: read.isClientModule,
    isServerActionModule: read.isServerActionModule,
    findServerActions: read.findServerActions,
    findCachedFunctions: read.findCachedFunctions,
    findRouteHandlers: (node: SgNode) => read.findRouteHandlers(node, o),
    componentOf: read.componentOf,
    findDataFetching: read.findDataFetching,
    findMetadata: read.findMetadata,
    findSegmentConfig: read.findSegmentConfig,
    findRequestApis: (node: SgNode) => read.findRequestApis(node, o),
    findRouteProps: (node: SgNode) => read.findRouteProps(node, o),
    findNavigations: read.findNavigations,
    /** middleware.ts. */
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
    pagesRouteBlockers: (node: SgNode) => edits.pagesRouteBlockers(node, o),
    canMovePagesRouteToApp: (node: SgNode) => edits.pagesRouteBlockers(node, o).length === 0,
    awaitRequestApis: (node: SgNode, opts: { unwrapProps?: boolean; reviewPassedProps?: boolean } = {}) => edits.awaitRequestApis(node, { ...o, ...opts }),
    promiseRouteProps: (node: SgNode, opts: { reviewUnknownProps?: boolean } = {}) => edits.promiseRouteProps(node, { ...o, ...opts }),
    replaceNextImport: edits.replaceNextImport,
    addDirective: edits.addDirective,
    setSegmentConfig: edits.setSegmentConfig,
    setConfigOption: config.setConfigOption,
    removeConfigOption: config.removeConfigOption,
    renameConfigOption: config.renameConfigOption,
  };
}

export type NextModel = ReturnType<typeof next>;
