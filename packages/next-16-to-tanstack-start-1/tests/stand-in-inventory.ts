// Deliberately exhaustive: a new file or runtime export must be reviewed for its
// environments and added to a render scenario (or marked as infrastructure).
import ts from "typescript";
import { STAND_IN_FILES } from "../stand-ins.generated.ts";

export const serverHooks = [
  "useRouter", "usePathname", "useSearchParams", "useParams",
  "useSelectedLayoutSegments", "useSelectedLayoutSegment",
] as const;

// For infrastructure, "rsc" means import coverage, not an app-facing API
// that can meaningfully be called from a page. Its behavior has separate tests.
export const infrastructure = {
  "action-reference-id.ts": ["rsc", "ACTION_REFERENCE_PREFIX ACTION_REFERENCE_EXPORT actionReferenceId readActionReferenceId"],
  "action-references.browser.ts": ["browser", "registerActionReference installActionCallback"],
  "action-references.rsc.ts": ["rsc", "registerActionReference installActionCallback"],
  "action-references.ts": ["rsc", "registerActionReference installActionCallback"],
  "action-args.ts": ["rsc", "ACTION_ARGS_FIELD encodeActionArgs decodeActionArgs"],
  "app-env.ts": ["config", "appEnv"],
  "actions.ts": ["rsc", "setActionRouter ACTION_ARGS_FIELD encodeActionArgs decodeActionArgs runAction serverAction"],
  "client.tsx": ["browser", ""],
  "client-navigation.tsx": ["ssr", "NavigationError"],
  "client-stylesheets.ts": ["config", "clientStylesheetNames"],
  "dev-server.ts": ["config", "devServer actionReferenceEnvironments flightControlDigests commonJsOnlyPackages forwardedHeadersDev basePathDev"],
  "exit-on-signal.ts": ["rsc", "pendingAfterWork exitOnSignal default"],
  "flight-control.ts": ["rsc", "flightRedirectTarget flightErrorDigest restoreFlightControl"],
  "flight-rows.ts": ["rsc", "checkFlightRows"],
  "forwarded-headers.ts": ["config/nitro", "fillForwardedHeaders"],
  "forwarded-headers-nitro.ts": ["nitro", "default"],
  "google-font-preloads.ts": ["config", "googleFontPreloads"],
  "google-fonts.ts": ["config", "googleFonts"],
  "html-navigation.ts": ["ssr", "streamWithNavigation"],
  "page-redirect-headers.ts": ["ssr", "defaultPageRedirectType DYNAMIC_PAGE_CACHE_CONTROL"],
  "instrumentation-startup.ts": ["nitro", "instrumentationStartup"],
  "instrumentation-types.ts": ["rsc", ""],
  "load-env.ts": ["config", ""],
  "size-limits.ts": ["types", ""],
  "static-images.ts": ["config", "staticImages"],
  "metadata-fields.ts": ["rsc", "alternateUrl applyTitleTemplate formatDetectionContent inheritedSocialImageUrl openGraphUrl resolveAppleWebApp resolveSocialDefaults resolveTwitterCard robotsContent selectIcons specifiedFields"],
  "metadata-route-types.ts": ["rsc", ""],
  "next/server-core.ts": ["config", "serializeCookie RequestCookies ResponseCookies NextURL NextRequest toNextRequest NextResponse nextRequestHeaders isNextResponseNext rewriteOf after NextFetchEvent userAgent"],
  "next/connection.ts": ["rsc", "connection finishRouteCookies"],
  "next/cookie-writes.ts": ["rsc", "cookieWrites"],
  "next/client-hook.ts": ["rsc", "requireClientComponent"],
  "next/constants.ts": ["config", "PHASE_EXPORT PHASE_PRODUCTION_BUILD PHASE_PRODUCTION_SERVER PHASE_DEVELOPMENT_SERVER PHASE_TEST PHASE_INFO setPhase phaseOfViteCommand currentPhase"],
  "next/internal-headers.ts": ["rsc", "PATH_PREFIX_HEADER ORIGINAL_COOKIE_HEADER INTERNAL_HEADER_PREFIX INTERNAL_REQUEST_HEADERS isInternalRequestHeader withoutInternalHeaders hasInternalHeader"],
  "next/page-headers.ts": ["rsc", "PAGE_LOCATION_HEADER"],
  "next/request.ts": ["rsc", "compileSource requestPath proxyCoversPath outsideBasePath basePathSlashLocation STATIC_FILE_ONLY_HEADERS STATIC_FILE_HEADERS mergeVary validHeaderName validHeaderValue HeaderRuleError ruleErrorResponse reportHeaderRule staticFileHeadersFrom staticFileHeaders applyStaticHeaders withStaticHeaders runNextPipeline bindPublicAssets continuePublicRequest isPublicContinuation serverFunctionCall localPage serverFunctionPages exactMatch withoutInternalHeaders pageChecks withPageHeaders refusalDetail withinCheckedCall claimRuleHeaders otherAnswersWithRuleHeaders"],
  "next/root-params.ts": ["rsc", "withRootParams"],
  "next/route-params.ts": ["rsc", "nextParams selectedSegments"],
  "next/syncable.ts": ["rsc", "syncable"],
  "next/test-router.tsx": ["test", "nextRouterTestUi"],
  "next/turbopack-env.ts": ["rsc", ""],
  "allowed-origins.ts": ["rsc", "allowedOrigins"],
  "next-config-at-build.ts": ["config", "bakeNextConfig bakeWarnings bakedModule clientImportError headerRuleProblems NITRO_STATIC_ID NITRO_STATIC_PIN nitroStaticHandler nextConfigAtBuild"],
  "next-page-request.ts": ["rsc", "setPageRouter pageLocation pageRedirect startInstance"],
  "next/allowed-origins.ts": ["rsc", "matchWildcardDomain isCsrfOriginAllowed originHostOf checkedOrigins isAllowedOrigin"],
  "pages-api.ts": ["rsc", "pagesApiHandler paramsOf parseBytes"],
  "path-prefix.ts": ["rsc", "pathPrefixRewrite setPathPrefixRouter"],
  "request-cache.ts": ["rsc", "cache"],
  "route-result.tsx": ["rsc", "ROUTE_FAILURE_MESSAGE publicRouteError BlockedMetadata DeferredRouteResult deferredLayout"],
  "route-work.ts": ["rsc", "ROUTE_FAILURE_MESSAGE publicRouteError headForNotFound blockingRouteWork documentAttributesWork createCompositeComponentWithGuard finishBlockingFlight recoverRouteWork readRouteMetadata metadataOutletFallback"],
  "default-not-found.tsx": ["rsc", "default"],
  "no-page.ts": ["rsc", "noPageNotFound"],
  "runtime-env.ts": ["nitro", "default"],
  "runtime-env-build.ts": ["config", "runtimeEnvBuild"],
  "runtime-env-bootstrap.mjs": ["config/nitro", "loadEnvFiles loadRuntimeEnv"],
  "runtime-env-bootstrap.d.mts": ["types", ""],
  "search.ts": ["rsc", "parseSearch stringifySearch"],
  "server-externals.ts": ["config", "lazyRequireExternals shipRequiredExternals optionalRequiresInDeps"],
  "server-function-pages.ts": ["config", "SERVER_FUNCTION_PAGES_PROTOCOL moduleFacts serverFunctionPages"],
  "server-function-pages-runtime.ts": ["nitro", "default"],
  "settle.ts": ["rsc", "settle"],
  "shallow-history.ts": ["browser", "shallowBrowserHistory shallowPageAnchor refreshVisiblePage"],
  "slots.tsx": ["rsc", "interceptedHref startSlots useSlotParams useSlotSegments interceptedNavigation SlotOutlet"],
  "static-headers-dev.ts": ["config", "applyToHead installDevPublicRange withPublicHeaders staticHeadersDev"],
  "static-handler.ts": ["config/nitro", "isByteRangeRequest nextRangePlan rangeNotSatisfiableAnswer rangeNotSatisfiable withNextRange wrapStaticHandler installStaticHeaders applyNextStaticMime"],
  "static-headers.ts": ["nitro", "default"],
  "static-proxy-dev.ts": ["config", "staticProxyDev"],
  "static-proxy-path.ts": ["config/nitro", "devPublicPath devHiddenPublicFileStatus assetIdentity canonicalSpelling canonicalPathOf hiddenPublicPath hiddenPublicFile hiddenPublicFileStatus hiddenPublicFileResponse"],
  "static-proxy.ts": ["nitro", "default"],
  "styled-jsx-env.d.ts": ["types", ""],
  "styled-jsx.ts": ["config", "styledJsx"],
  "vite-env.d.ts": ["types", ""],
} as const;

// Each scenario points at runtime exports it actually uses. The same export
// can appear in both contexts; coverage is a union for inventory accounting.
export const scenarios = {
  "shared": {
    "geist/font.ts": "GeistSans GeistMono",
    "next/dynamic.tsx": "default",
    "next/error.tsx": "default",
    "next/font.ts": "default localFamily fontParts nextFont localFont",
    "next/form.tsx": "default",
    "next/image-component.tsx": "default",
    "next/image-props.ts": "getImageProps",
    "next/image.tsx": "default getImageProps",
    "next/link.tsx": "default formatUrl",
    "next/script.tsx": "default",
  },
  "server-apis": {
    "metadata.ts": "DEFAULT_VIEWPORT documentThemeColors fileManifest guardWithPageHead routeHead metadataToHead robotsToText sitemapToXml",
    "next/cache.ts": "markRevalidated wasRevalidated revalidateTag updateTag revalidatePath refresh unstable_cache unstable_noStore noStore cacheLife unstable_cacheLife cacheTag unstable_cacheTag unstable_expirePath unstable_expireTag",
    "next/font-google.ts": "", // The template is empty; the fixture also exercises the synthesized Inter export.
    "next/headers.ts": "headers cookies",
    "next/server.ts": "connection appRouteResponse serializeCookie RequestCookies ResponseCookies NextURL NextRequest toNextRequest NextResponse nextRequestHeaders isNextResponseNext rewriteOf after NextFetchEvent userAgent",
  },
  "navigation": {
    "next/navigation.ts": `RedirectType redirect permanentRedirect notFound unstable_rethrow ReadonlyURLSearchParams useServerInsertedHTML ${serverHooks.join(" ")}`,
    "next/web-vitals.ts": "useReportWebVitals",
  },
} as const;

export function names(value: string): string[] {
  return value ? value.split(" ") : [];
}

// Inspect emitted JS rather than matching 'export' in source text, so type
// exports, export lists, aliases and default assignments are handled correctly.
export function runtimeExports(path: string): string[] {
  if (path.endsWith(".d.ts") || path.endsWith(".d.mts")) return [];
  const source = STAND_IN_FILES[path];
  if (source === undefined || !/\.(tsx?|mjs)$/.test(path)) throw new Error(`Classify new stand-in format: ${path}`);
  const output = ts.transpileModule(source, {
    fileName: path,
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve },
  }).outputText;
  const ast = ts.createSourceFile(path, output, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX);
  const binding = (name: ts.BindingName): string[] =>
    ts.isIdentifier(name) ? [name.text] : name.elements.flatMap(part => ts.isBindingElement(part) ? binding(part.name) : []);
  return ast.statements.flatMap(node => {
    if (ts.isExportAssignment(node)) return ["default"];
    if (ts.isExportDeclaration(node)) {
      if (!node.exportClause && path === "next/server.ts" && node.moduleSpecifier &&
          ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === "./server-core.ts")
        return runtimeExports("next/server-core.ts");
      if (!node.exportClause) throw new Error(`Inventory must resolve wildcard re-export in ${path}`);
      return ts.isNamedExports(node.exportClause) ? node.exportClause.elements.map(element => element.name.text) : [node.exportClause.name.text];
    }
    const modifiers = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
    if (!modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) return [];
    if (modifiers.some(modifier => modifier.kind === ts.SyntaxKind.DefaultKeyword)) return ["default"];
    if (ts.isVariableStatement(node)) return node.declarationList.declarations.flatMap(declaration => binding(declaration.name));
    if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) return [node.name?.text ?? "default"];
    throw new Error(`Inventory must resolve export ${node.getText(ast)} in ${path}`);
  }).sort();
}
