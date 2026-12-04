// Next.js 16 (app router) to TanStack Start, as building blocks. A repo's own
// workflow calls migrateFromNextToStart(ctx) and puts its extra steps before
// or after it; the steps and transforms are exported for finer control.
export {
  SUPPORT_DIR,
  findStartApp,
  raiseCatalogEntries,
  workspaceVersions,
  type CatalogRaise,
  inApp,
  metadataRouteFiles,
  migrateFromNextToStart,
  planStartRoutes,
  rewriteAppCode,
  rewriteAppConfig,
  rewriteRouterTests,
  slotFlags,
  writeStartRoutes,
  type MigrateOptions,
  type StartApp,
} from "./migrate.ts";
export { planRoutes, paramsExpression, type Plan, type PlannedRoute, type NextRouteFile } from "./plan.ts";
export { emitRoute, relativeImport } from "./emit.ts";
export { readFacts, type SourceFacts } from "./facts.ts";
export { migrateRoot } from "./root.ts";
export { MODULE_MAP, mappedSpecifier, migrateInstrumentation, migrateReactCache, migrateUseServer, migrateWorkerUrls, rewriteModules } from "./code.ts";
export { VERSIONS, migrateNextConfig, migratePackageJson, migrateTsconfig, viteConfigText } from "./config.ts";
export { migrateDockerfile, migrateDockerfileAt } from "./docker.ts";
export { findAssetReads, workspacePackageSources, type Flag, type InlinedRead } from "./assets.ts";
export { NEXT_SERVER_EXTERNALS } from "./next-externals.ts";
export { migrateRouterTest, testRouterText } from "./router-tests.ts";
