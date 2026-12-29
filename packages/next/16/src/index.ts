import type { SgNode } from "codemod/ast-grep";
import * as appRouter from "./app-router.ts";
import { typedRouteKeys } from "./typed-routes.ts";
import * as config from "./config.ts";
import { leftInImage, getNextImage } from "./docker.ts";
import * as edits from "./edits.ts";
import { NEXT_SERVER_EXTERNALS, NEXT_SERVER_FILE_ASSETS } from "./externals.ts";
import { getPagesApiRoutes } from "./pages-api.ts";
import { nextEntryPointRules } from "./entries.ts";
import * as project from "./project.ts";
import * as read from "./read.ts";
import { security } from "./security.ts";
import { findStaticImageModules, stockImageLoader } from "./static-image-modules.ts";
import { getStyledJsxCompiler } from "./styled-jsx.ts";
import { fileOf, findNextImports, isNextApi, nextImportOf } from "./syntax.ts";

export type { AppRouterApp, AppRouterFile, ConventionFile, ImageFile, MetadataFile, NextConfigObject } from "./app-router.ts";
export type { Flag, InlinedRead, RuntimeAssetRead } from "./assets.ts";
export { getWorkspaceDependencyDirs } from "./assets.ts";
export { FORBIDDEN_RUNTIME_PATH } from "./runtime-path-policy.ts";
export { getRootLockfiles } from "./boundary-lockfiles.ts";
export type { NextConfig, ConfigOption } from "./config.ts";
export { nextCompression, unreadSentryWrapper } from "./config.ts";
export { turbopackAliasFacts } from "./turbopack-aliases.ts";
export type { StaticImageModuleForm, StaticImageModuleReference, StaticImageModuleUnknown } from "./static-image-modules.ts";
export type { ImageFlag, NextImage } from "./docker.ts";
export type { FontCall, FontFile, FontOptions, FontScan, FontSource } from "./fonts.ts";
export { googleFontUrl } from "./google-fonts.ts";
export type { RouteModule } from "./route-module.ts";
export type { PagesApiRoute } from "./pages-api.ts";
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
  SegmentConfig,
  SegmentConfigKey,
  ServerAction,
} from "./read.ts";
export type { NextImport, NextImportResolution } from "./syntax.ts";
export { accessedProperty, identifierName, propertyName, stringValue } from "./syntax.ts";
export type { UnknownFact } from "./facts.ts";
export { MAJOR, readPageExtensions } from "./project.ts";

/** eslint-config-next 16 loads its Babel parser from next/dist/compiled at
 * config evaluation time, even if the project only lints TypeScript. The
 * separate /typescript entry and @next/eslint-plugin-next don't load it. */
export function loadsNextLintParser(specifier: string): boolean {
  return specifier === "eslint-config-next" || specifier === "eslint-config-next/core-web-vitals" ||
    specifier === "eslint-config-next/parser" || specifier === "next/dist/compiled/babel/eslint-parser";
}
export { appPathForPagesFile, movedHref, parseSegment, routeForHref, routeMatches, urlPath } from "./paths.ts";

const OPTION_KEYS = new Set(["checkVersion"]);

/**
 * The Next.js 16 model: read helpers and edit helpers for the Next.js app a
 * file is in. A helper that resolves a file's app throws when the app's
 * package.json and lockfile put it on another major, naming the file and
 * the declared range; `next({ checkVersion: false })` skips that check.
 *
 * ```ts
 * import { next } from "@codemod-models/next-16";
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
    /** The Next.js app a file belongs to: its version, routers' directories, config file. */
    appOf: (node: SgNode | string) => project.appOf(path(node), o),
    /** Every Next.js 16 app in the target (every app, with `checkVersion: false`). */
    findApps: () => project.findApps(o),
    /** Forget the apps read so far (an install changed node_modules): the next read re-reads next.config's plugins. */
    forgetApps: project.forgetApps,

    /** The app router app at `dir`, else the target's only one; an app whose version can't be read counts. */
    getAppRouterApp: appRouter.getAppRouterApp,
    getAppRouterApps: appRouter.getAppRouterApps,
    getAppRouterFiles: appRouter.getAppRouterFiles,
    typedRouteKeys,
    getGlobalNotFoundFiles: appRouter.getGlobalNotFoundFiles,
    getDocumentLayouts: appRouter.getDocumentLayouts,
    getRouteModules: appRouter.getRouteModules,
    getRouteModuleInventory: appRouter.getRouteModuleInventory,
    getParallelSlots: appRouter.getParallelSlots,
    getMetadataFiles: appRouter.getMetadataFiles,
    getImageFiles: appRouter.getImageFiles,
    findStaticImageModules, stockImageLoader,
    getSourceFiles: appRouter.getSourceFiles,
    getStyleSources: appRouter.getStyleSources,
    usesEsModules: appRouter.usesEsModules,
    getProxyFile: appRouter.getProxyFile,
    getProxyModule: appRouter.getProxyModule,
    getInstrumentationFile: appRouter.getInstrumentationFile,
    getNextConfig: appRouter.getNextConfig,
    getPackagesImportingNext: appRouter.getPackagesImportingNext,
    getPostcssTailwind: appRouter.getPostcssTailwind,
    getFonts: appRouter.getFonts,
    getStyledJsxCompiler,
    getTracedAssetReads: appRouter.getTracedAssetReads,
    /** The pages router's API routes beside the app router: each file's URL, default export, `config` and uses of what only Next.js's server runs. */
    getPagesApiRoutes,
    /** The packages Next.js keeps out of the server bundle by default. */
    getServerExternalPackages: (): string[] => [...NEXT_SERVER_EXTERNALS],
    getServerFileAssetPackages: (): string[] => [...NEXT_SERVER_FILE_ASSETS],
    /** The npm packages that are Next.js itself or only work inside its build. */
    getOwnPackages: (): string[] => ["next", "eslint-config-next", "@next/eslint-plugin-next", "@lingui/swc-plugin", "@lingui/loader"],
    /** What a Dockerfile does with one Next.js app: its standalone recipes, as `@codemod-models/docker-1` server recipes. */
    getDockerImage: getNextImage,
    leftInImage,

    routeOf: (node: SgNode | string) => read.routeOf(node, o),
    findRoutes: (node?: SgNode | string, opts: { kinds?: readonly read.Route["kind"][] } = {}) => read.findRoutes(node, { ...o, ...opts }),
    layoutsOf: (route: read.Route) => read.layoutsOf(route, o),
    segmentFilesOf: (route: read.Route, kind?: read.Route["kind"]) => read.segmentFilesOf(route, kind, o),
    routeForLink: (node: SgNode, href: string) => read.routeForLink(node, href, o),

    findNextImports,
    nextImportOf,
    isNextApi,
    isClientModule: read.isClientModule,
    isServerActionModule: read.isServerActionModule,
    findServerActions: read.findServerActions,
    findCachedFunctions: read.findCachedFunctions,
    isServerImportType: read.isServerImportType,
    connectionUses: (node: SgNode) => read.connectionUses(node, o),
    findRouteHandlers: (node: SgNode) => read.findRouteHandlers(node, o),
    componentOf: read.componentOf,
    findDataFetching: read.findDataFetching,
    findMetadata: read.findMetadata,
    findSegmentConfig: read.findSegmentConfig,
    findRequestApis: (node: SgNode) => read.findRequestApis(node, o),
    findNavigations: read.findNavigations,
    findStaticRedirectTargets: read.findStaticRedirectTargets,
    routerModule: read.routerModule,
    /** proxy.ts, else the deprecated middleware.ts. */
    middlewareOf: (node: SgNode | string) => read.middlewareOf(node, o),
    getEntryPointRules: () => nextEntryPointRules(o),
    /**
     * What the security models need: the inputs of route handlers, server actions and pages, the
     * entry points with the proxy and wrappers before each, and the shape of a hand-written guard.
     * It never checks the declared version: an audit reads what is there.
     */
    security,

    configOf: (node: SgNode | string) => config.configOf(node, o),
    findConfigOptions: config.findConfigOptions,
    configOptionOf: config.configOptionOf,
    configRoutesOf: config.configRoutesOf,

    moveRoute: (node: SgNode | string, from: string, to: string) => edits.moveRoute(node, from, to, o),
    movePagesRouteToApp: (node: SgNode) => edits.movePagesRouteToApp(node, o),
    getPagesRouteBlockers: (node: SgNode) => edits.getPagesRouteBlockers(node, o),
    canMovePagesRouteToApp: (node: SgNode) => edits.getPagesRouteBlockers(node, o).length === 0,
    awaitRequestApis: (node: SgNode) => edits.awaitRequestApis(node, o),
    replaceNextImport: edits.replaceNextImport,
    addDirective: edits.addDirective,
    setSegmentConfig: edits.setSegmentConfig,
    setConfigOption: config.setConfigOption,
    removeConfigOption: config.removeConfigOption,
    renameConfigOption: config.renameConfigOption,
  };
}

export type NextModel = ReturnType<typeof next>;
