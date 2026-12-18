// Extraction recipe for the entry point, separate from the declaration manifest.
const installer = "FromStep<ReturnType<typeof installCommands>>";
const inventory = "FromStep<NextInventory>";
const plan = "FromStep<Plan>";
const routes = "FromStep<ReturnType<typeof fileRoutes>>";
const tests = "FromStep<ReturnType<typeof routerTests>>";
const loads = "FromStep<ReturnType<typeof modulesTestsLoad>>";
const code = "FromStep<ReturnType<typeof appCode>>";
const setup = "FromStep<ReturnType<typeof buildSetup>>";
const manifests = "FromStep<ManifestPlan>";
const testSetup = "FromStep<ReturnType<typeof typeAndTestSetup>>";
const docker = "FromStep<ReturnType<typeof rewriteDockerfile>>";
const app = "app: NextApp";
const flags = "readonly FromStep<Flag>[]";

// Each callback stays in the same step. Only its body moves. Nested calls name
// the wrapper whose callback moves, so forEachFile/dependencyGraph still run as steps.
export const callbacks = [
  ["Look for apps this workflow already moved to TanStack Start", "inspect", "readPriorMigrations",
    `wantedDir: string | null, apps: readonly string[], params: Params`, "wantedDir, apps, params"],
  ["Find the app that uses Next.js's app router", "inspect", "findNextApp",
    `wanted: string | null, manifestFlags: ${flags}`, "wanted, manifestFlags"],
  ["Check that the files TanStack Start writes are free in the app", "inspect", "checkStartFiles",
    "foundApp: NextApp", "foundApp"],
  ["Check the first install left the package manager's config as it was", "inspect", "checkFirstInstallConfig",
    `installer: ${installer}, params: Params`, "installer, params"],
  ["List packages that declare next as a peer dependency", "inspect", "nextPeersOf",
    "graph: DependencyGraph", "graph", "dependencyGraph"],
  ["Inventory the Next.js app: routes, config, fonts, assets", "inspect", "inventoryNextApp",
    `${app}, nextPeers: FromStep<ReturnType<typeof nextPeersOf>>`, "app, nextPeers"],
  ["Find modules outside the app that import next/link or next/navigation", "stand-ins", "navigationImports",
    "file: { text: string }", "file", "forEachFile"],
  ["Rewrite Dockerfiles to copy and start Nitro's .output instead of Next.js's standalone server", "manifests", "rewriteDockerfile",
    "file: { path: string; text: string }, app: NextApp, deletedConfig: string | null", "file, app, deletedConfig", "forEachFile"],
  ["Write every planned change and update package.json's dependencies and scripts", "write", "writeMigration",
    `${app}, manifests: ${manifests}, pieces: readonly FromStep<Written>[], code: ${code}, otherWrites: readonly string[], plannedChanges: readonly CommitChange[], dockerfiles: { outputs: readonly ${docker}[] }, installer: ${installer}`,
    "app, manifests, pieces, code, otherWrites, plannedChanges, dockerfiles, installer"],
  ["Record the package manager's config as the migration left it", "write", "recordWrittenConfig", app, "app"],
  ["Flag Next asset URLs in untouched files", "write", "untouchedNextAssetUrls",
    "file: { path: string; text: string }, written: readonly string[]", "file, written", "forEachFile"],
];

// These ranges contain a complete local computation. Landmarks are statement
// starts/ends in the function, not source line numbers. A missing or ambiguous
// landmark requires updating the recipe rather than silently dropping code.
export const ranges = [
  {
    module: "workflow", name: "resumeMigration",
    start: "const files = await step(", end: "flagged: [...manifestFlags, ...sorting.flagged], finalize };",
    signature: `marker: FromStep<Marker>, params: Params, manifestFlags: ${flags}`,
    use: "return resumeMigration(marker, params, manifestFlags);",
    async: true,
  },
  {
    module: "run-data", name: "unusedStandInsFor",
    start: "const unusedStandIns = [", end: 'unusedStandIns.push("next/web-vitals");',
    signature: `code: { standInsKept: readonly string[] }, inventory: { packagesImportingNext: readonly string[]; webVitals: boolean }, importedOutsideApp: { outputs: readonly (readonly string[])[] }, tests: { routerTests: readonly string[] }, rootParams: FromStep<RootParamsPlan> | null`,
    use: "const unusedStandIns = unusedStandInsFor(code, inventory, importedOutsideApp, tests, rootParams);",
    tail: "return unusedStandIns;",
  },
  {
    module: "run-data", name: "dockerfileScope",
    start: "const dockerfileGlobs = [", endBefore: "const dockerfiles = await step(",
    signature: `inApp: string, setup: ${setup}`,
    use: "const { dockerfileGlobs, deletedConfig } = dockerfileScope(inApp, setup);",
    tail: "return { dockerfileGlobs, deletedConfig };",
  },
  {
    module: "run-data", name: "migrationResult",
    start: "const migrated = {", endBefore: "const finalize = params.finalize",
    signature: `
  ${app}, code: ${code}, routes: ${routes}, setup: ${setup}, tests: ${tests},
  dockerfiles: { outputs: readonly ${docker}[] }, installer: ${installer},
  rootParams: FromStep<RootParamsPlan> | null, manifestFlags: ${flags}, inventory: ${inventory},
  manifests: ${manifests}, testLoadsFlag: ${flags}, typesAndTests: ${testSetup},
  untouchedNextUrls: { outputs: readonly (readonly FromStep<Flag>[])[] }`,
    use: `const migrated = migrationResult(
    app, code, routes, setup, tests, dockerfiles, installer, rootParams,
    manifestFlags, inventory, manifests, testLoadsFlag, typesAndTests, untouchedNextUrls,
  );`,
    tail: "return migrated;",
  },
  {
    module: "run-data", name: "finishMigrationReport",
    start: "const sorting = sortReport(finalize?.sortedImports", end: "return finalize ? { ...migrated, finalize } : migrated;",
    typeParams: `<T extends { sortedImports: ReturnType<typeof importSortOutcome> | null }>`,
    signature: `migrated: ReturnType<typeof migrationResult>, app: Pick<NextApp, "dir">, testLoadsFlag: ${flags}, inventory: { incompleteSafetyChecks: number }, finalize: T | undefined`,
    use: "return finishMigrationReport(migrated, app, testLoadsFlag, inventory, finalize);",
  },
];

export const contracts = {
  inspect: "type NextInventory = ReturnType<typeof inventoryNextApp>;",
};

export const extractionImports = [
  'import type { DependencyGraph } from "codemod/deps";',
];

export const entryTypes = {
  inventory: "FromStep<NextInventory>",
  plan: "FromStep<Plan>",
  rootParams: "FromStep<RootParamsPlan> | null",
  code: "FromStep<Written & AppCode>",
  setup: "FromStep<Written & BuildSetup>",
  manifests: "FromStep<ManifestPlan>",
};

// These short comments label data at the point it enters the pipeline. Keep
// them here so splitting a later monolith adds the same tour of the workflow.
export const captions = [
  ["const { apps, manifestFlags }", "Apps with a visible Next manifest, plus flags for manifests the engine omitted."],
  ["const foundApp = await step", "The selected app. Check Start's output paths and Next's convention files before installing."],
  ["const app = afterInstallFiles", "Re-check the selected app and its convention files if a frozen install ran."],
  ["const nextPeers = await step", "Peer names and the lockfiles the dependency graph was able to read."],
  ["const inventory = await step", "Read-only NextInventory: sources, route facts, config and runtime inputs. No writes yet."],
  ["const plan = await step", "Plan: proposed Router file paths, layouts and collisions, not emitted files."],
  ["const rootParams = await step", "RootParamsPlan records which root params can keep working through a stand-in."],
  ["const pagesApi = await step", "PagesApiClassification: compatible handlers at the same URL, plus diagnostics for the rest."],
  ["const routes = await step", "Written plans carry changes and paths; this one also claims the layout files it owns."],
  ["const tests = await step", "Router test edits, with flagged tests left for review."],
  ["const testLoads = await step", "TestLoads maps module reachability and mocks; unknown loads make rewrites conservative."],
  ["const code = await step", "AppCode rewrites the remaining files and tracks whole-file ownership and stand-ins kept."],
  ["const importedOutsideApp = await step", "Check the rest of the repo before dropping stand-ins that another package still imports."],
  ["const standIns = await step", "Emit support modules only for the Next APIs that still need them."],
  ["const tsconfig = await step", "Read effective path aliases once for build and test config."],
  ["const setup = await step", "BuildSetup describes the converted build and retains unsupported settings as flags."],
  ["const typesAndTests = await step", "Plan the matching aliases in TS and test configs; record whether Jest stays."],
  ["const manifests = await step", "ManifestPlan updates dependencies and scripts to match the planned build."],
  ["const { dockerfileGlobs", "Include repo-root and app Dockerfiles; use the build plan to spot stale config copies."],
  ["const pieces = [", "The exact set of write plans, in commit order. Whole-file writes must not overlap."],
  ["const editedManifests = await step", "The only migration write: check ownership, apply the plans and save an unfinished marker."],
  ["const testLoadsFlag = unknownTestLoads", "Collect flags for incomplete test analysis and files we deliberately didn't edit."],
  ["const finalize = params.finalize", "Refresh, sort/format, check a frozen install, then mark the migration finished."],
];

export const layerDescriptions = {
  shared: "Workflow params, serialized-step contracts, shared paths and syntax helpers.",
  "model-helpers": "Step-only model access and file helpers shared by the writers.",
  inspect: "Discover apps and markers, check installs, and snapshot the selected Next app.",
  "route-plan": "Decide route paths, compatibility and root params without generating files.",
  fonts: "Translate Next font calls into stand-in definitions and CSS.",
  "stand-ins": "Map retained Next imports and emit only the support modules they need.",
  navigation: "Prove native link and navigation rewrites; count the cases that stay on stand-ins.",
  "module-rewrites": "Rewrite module imports, actions, instrumentation and worker URLs.",
  config: "Translate supported Next config values and report what can't be carried across.",
  "route-output": "Generate the route files and track which source layouts the route writer owns.",
  tests: "Plan router test edits and trace test imports and mocks.",
  "app-code": "Plan remaining source changes without touching files owned by other writers.",
  "build-templates": "Generate Vite, server and router text, including runtime asset tracing.",
  "build-setup": "Plan the build files using the app inventory and source rewrite results.",
  "test-config": "Plan matching TypeScript and test aliases and replace supported Jest wrappers.",
  manifests: "Plan dependency, package script and Dockerfile changes for the new runtime.",
  write: "Commit the plans together, snapshot package manager config, and flag untouched URLs.",
  finalize: "Read the formatter setup and check the package manager config during finalization.",
  "run-data": "Combine plans and flags without using step-only APIs, so resume can replay safely.",
};
