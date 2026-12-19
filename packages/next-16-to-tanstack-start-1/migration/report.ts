import { parse } from "codemod/ast-grep";
import { createFile, files } from "codemod/files";
import { commitChanges } from "codemod/workflow";
import { next, stringValue, unreadSentryWrapper } from "@codemod-models/next-16";
import type { AppRouterApp, AppRouterFile, Flag } from "@codemod-models/next-16";
import {
  buildReport, probeScript, renderReport, reportDestination, sampleRoute,
} from "@codemod-models/migration-report";
import type { Check, Issue, Location, MigrationReport, Route } from "@codemod-models/migration-report";
import { checkConventionSources, inventoryNextApp, startFilesTaken, workspaceChildWhy } from "./inspect.ts";
import { multipleDocuments } from "./multiple-documents.ts";
import { planFileRoutes, planRootParams } from "./route-plan.ts";
import { pathExists } from "./model-helpers.ts";
import { fingerprint, inApp, markerPath, STAND_INS_DIR } from "./shared.ts";
import type { FromStep } from "./shared.ts";
import { readAppTsconfig } from "./test-config.ts";
import { couldExport, decodedKey } from "./config.ts";

const workflow = "next-16-to-tanstack-start-1";
type Details = Pick<Issue, "bucket" | "severity" | "next" | "verify" | "rerun" | "appChange" | "workflowChange" | "smallerChange" | "rerunInstructions">;
const details = {
  "report-path": {
    bucket: "app-specific", severity: "blocks-migration",
    next: "Choose a new, target-relative JSON sidecar that is not the workflow marker.",
    verify: "Check the requested sidecar is not an existing project file or alias.",
    appChange: "The app source needs no rewrite. Use a new path such as compatibility.json; that already-supported argument leaves project files alone.",
    rerun: true,
  },
  "select-app": {
    appChange: "Expose the actual App Router entry in app/ or src/app/ with a visible package.json declaring Next.js 16. The supported source shape is a selectable App Router app in the target.",
    bucket: "app-specific", severity: "blocks-migration",
    next: "Point the workflow at the repository root and select the intended Next.js 16 App Router app.",
    verify: "Confirm its manifest, router directory, and package-manager workspace declaration are visible.", rerun: true,
  },
  "output-conflict": {
    appChange: "Move authored files that occupy the generated Start paths to a nonreserved directory and update their source imports. The workflow supports the original Next app once its target output paths are free.",
    bucket: "app-specific", severity: "blocks-migration",
    next: "Move the pre-existing Start entry or generated route tree aside after checking who owns it.",
    verify: "Check that the migration's output paths are free before rerunning.", rerun: true,
  },
  "workspace-root": {
    appChange: "Keep the app in its declared workspace with its root package-manager config and lockfile visible. Select the app from that root; no change to app behavior is required.",
    bucket: "app-specific", severity: "blocks-migration",
    next: "Run from the package-manager workspace root and specify the app directory.",
    verify: "Confirm the workspace manifest and lockfile are inside the target.", rerun: true,
  },
  "request-conventions": {
    appChange: "Keep one real proxy or middleware and one instrumentation entry, as ordinary readable files under the selected workspace. Statically readable Next convention paths already migrate.",
    bucket: "app-specific", severity: "blocks-migration",
    next: "Make the active Next config, proxy, and instrumentation visible and unambiguous.",
    verify: "Check the request boundary and startup hooks on the stock build before changing frameworks.", rerun: true,
  },
  botid: {
    appChange: "Only if the owner can prove an equivalent non-Next protection, express it as source proxy/handler behavior and remove the Next config adapter. The supported post-shape is one authored Next proxy whose guards can be carried over; otherwise leave the app unchanged.",
    bucket: "app-specific", severity: "blocks-migration",
    next: "Replace the Next-only BotID integration with an independently verified equivalent before migrating; do not remove protection just to proceed.",
    verify: "Verify protected requests are rejected and approved requests still succeed.", rerun: true,
  },
  "sentry-request-integration": {
    workflowChange: {
      step: "Check Next.js convention files before installing",
      file: "migration/inspect.ts",
      extensionPoint: "expectedConventions",
      model: "@codemod-models/next-16",
      fact: "unreadSentryWrapper and the resolved options object",
      recognize: "A bound withSentryConfig call with a proved option set, distinguishing build-only, tunnel and runtime hooks.",
      emit: "Vite build options only for mapped effects; keep refusal for an unproved request integration.",
      parity: "Source-map visibility and upload lifecycle must match, and no request protection or instrumentation may be dropped.",
      fixture: "A build-only wrapper with no actuator side effects, beside unknown and active tunnel controls.",
      gates: ["Compare emitted artifact contents", "Verify request hooks on both builds", "Assert no writes for unsupported configurations"],
    },
    bucket: "not-yet-supported", severity: "blocks-migration",
    next: "Separate exact build-only options from runtime Sentry integrations; preserve request integrations before retrying.",
    verify: "Verify build artifact policy and the behavior of every request path used by the integration.", rerun: true,
  },
  "static-export": {
    workflowChange: {
      step: "Reject an unproved static-export deployment before writing",
      file: "migration/config.ts",
      extensionPoint: "couldExport / migrateNextConfig",
      model: "@codemod-models/next-16",
      fact: "nextConfig.members and routeModuleInventory.generateStaticParams",
      recognize: "A proved effective output export and executable, fully enumerable static-parameter set.",
      emit: "Start prerender config containing every generated path and an artifact-only deployment.",
      parity: "Compare generated paths, document statuses and assets; refuse if any runtime or dynamic dependency is unproved.",
      fixture: "An export with one generated dynamic segment, one 404 and one static asset.",
      gates: ["Build stock Next static output and Start prerender", "Compare full on-disk URL inventory and bytes", "Refuse a generator that needs runtime state"],
    },
    bucket: "not-yet-supported", severity: "blocks-migration",
    next: "Verify an actual static Start artifact for every generated route before changing deployment; choose the server branch explicitly only if that is the real deployment target.",
    verify: "Compare the stock export's generated routes, statuses, entry files, and assets.", rerun: true,
  },
  "multiple-documents": {
    workflowChange: {
      step: "Map each app router file to a TanStack Router route file",
      file: "migration/multiple-documents.ts",
      extensionPoint: "multipleDocuments",
      model: "@codemod-models/next-16",
      fact: "appRouterFiles, documentLayouts and routeModuleInventory",
      recognize: "Each page maps to exactly one HTML/body shell with a proved guard and locale contract.",
      emit: "Route-owned Start document roots and full document navigations only when switching owners.",
      parity: "Match signed-out/signed-in and locale shell selection; refuse any overlapping or unproved ownership.",
      fixture: "Two route groups with independent literal shells, plus an unproved dynamic shell.",
      gates: ["Compare HTML and body attributes", "Check full-page transitions and protected URLs", "Assert the unsupported branch stops before writes"],
    },
    bucket: "not-yet-supported", severity: "blocks-migration",
    next: "Prove each route group's document shell and its request policies before migrating.",
    verify: "Compare each full document and navigation between groups, including locale and guard behavior.", rerun: true,
  },
  "root-params": {
    workflowChange: {
      step: "Check next/root-params imports and the root layout before writing",
      file: "migration/route-plan.ts",
      extensionPoint: "planRootParams",
      model: "@codemod-models/next-16",
      fact: "root layout ownership and appRouterFiles.params",
      recognize: "Proved dynamic params belonging to exactly one root owner for each route.",
      emit: "An equivalent parameter accessor scoped to that Start document and render.",
      parity: "Match serialized parameter values and their lifetime; refuse cross-owner ambiguity.",
      fixture: "Two requests with distinct locale/root parameters and a route whose root ancestry is ambiguous.",
      gates: ["Compare both parameter results", "Verify request isolation", "Assert ambiguity fails before writes"],
    },
    bucket: "not-yet-supported", severity: "blocks-migration",
    next: "Prove the root layout and its parameter ownership rather than guessing root params.",
    verify: "Request routes that exercise each root param and compare their values and output.", rerun: true,
  },
  "private-next-import": {
    appChange: "Replace a private router import in tests with a public Next API or compare the same route through an HTTP request. The supported source shape has only public Next imports or framework-neutral tests.",
    rerunInstructions: "Make and verify the test/source change on the original Next checkout, then rerun the workflow on that checkout. Do not rewrite generated routing files.",
    bucket: "app-specific", severity: "breaks-build",
    next: "Replace private Next imports with public APIs or adjust Next-specific tests before migrating.",
    verify: "Run the affected tests and typecheck on the original and migrated app.", rerun: true,
  },
  "styled-jsx": {
    workflowChange: {
      step: "Write vite.config, app.config, server.ts and router.tsx from next.config",
      file: "migration/build-templates.ts",
      extensionPoint: "viteConfigText",
      model: "@codemod-models/next-16",
      fact: "JSX sourceFiles containing the styled-jsx style convention",
      recognize: "A proved scoped or global styled-jsx form with its own compiler/runtime boundary.",
      emit: "The documented styled-jsx transform and streaming-safe style registry.",
      parity: "Compare selector scope and when styles reach the head; flag unknown transform shapes.",
      fixture: "A streamed page with two identically named classes in different styled-jsx scopes.",
      gates: ["Build both apps", "Compare head styles before hydration", "Verify browser styles across navigation"],
    },
    bucket: "not-yet-supported", severity: "changes-behavior",
    next: "Verify the stylesheet scoping and head insertion before releasing the migrated app.",
    verify: "Compare styling before hydration and across client navigation.", rerun: false,
  },
  "streaming-not-found": {
    workflowChange: {
      step: "Rewrite each page, layout and route handler as a TanStack Router file route",
      file: "migration/route-output.ts",
      extensionPoint: "fileRoutes and the streaming notFound status diagnostic",
      model: "@codemod-models/next-16",
      fact: "routeModuleInventory and root layout suspension before a nested notFound",
      recognize: "A nested notFound behind an async document boundary where Next can commit 200 before it resolves.",
      emit: "An equivalent late not-found UI without changing a committed status, or retain the exact flag.",
      parity: "Compare early and late not-found timing and ensure neither loses the boundary UI.",
      fixture: "A direct early 404 and an asynchronously suspended root whose nested page signals notFound.",
      gates: ["Compare raw document status and body", "Check the boundary UI after streaming", "Verify no change to early 404"],
    },
    bucket: "not-yet-supported", severity: "changes-behavior",
    next: "Verify the status and not-found boundary after a streamed document has started, not just a hydrated screenshot.",
    verify: "Compare early and late not-found HTTP statuses and the final UI.", rerun: false,
  },
  "markdown-response": {
    bucket: "verify", severity: "review",
    next: "Compare the bytes of each text or Markdown response from both real servers.",
    verify: "Check that generated links, async component sections, and code blocks match; a 200 alone does not prove content parity.", rerun: false,
  },
  "route-skipped": {
    workflowChange: {
      step: "Map each app router file to a TanStack Router route file",
      file: "migration/route-plan.ts",
      extensionPoint: "planFileRoutes",
      model: "@codemod-models/next-16",
      fact: "AppRouterFile.segments and slot",
      recognize: "The reported Next route convention's exact matching and render semantics.",
      emit: "A Start route or local stand-in only after proving the same matcher and boundaries.",
      parity: "No silent deletion; keep the flag when equivalent routing is not proven.",
      fixture: "A source route using the reported convention with adjacent fallback and missing routes.",
      gates: ["Compare direct and client navigations", "Verify statuses and layout ownership", "Exercise unknown patterns as negative controls"],
    },
    bucket: "not-yet-supported", severity: "changes-behavior",
    next: "Review each skipped route or segment convention; implement equivalent routing before releasing.",
    verify: "Request affected URLs and check interception, fallthrough, status and visible UI.", rerun: false,
  },
  "next-config-option": {
    bucket: "verify", severity: "review",
    next: "Review the unsupported Next configuration or build-plugin behavior before shipping.",
    verify: "Compare the affected build or runtime behavior against the stock app.", rerun: false,
  },
  "standalone-launcher": {
    workflowChange: {
      step: "Plan package.json: Next.js's dependencies and scripts replaced with TanStack Start's",
      file: "migration/manifests.ts",
      extensionPoint: "manifestPlan and migrateScript",
      model: "@codemod-models/next-16",
      fact: "nextConfig's literal output member and absence of an authored server.js",
      recognize: "A plain node server.js launcher, a proved Next standalone output and no owned server.js file.",
      emit: "Change only the matched script to node .output/server/index.mjs.",
      parity: "Keep every custom server entry, nonliteral output and complex option intact; do not replace the shell command based on its name alone.",
      fixture: "One literal standalone app with a bare start script and one with a committed custom server.js.",
      gates: [
        "Run node --test --test-name-pattern='standalone start scripts|bare standalone start script' tests/app.test.ts in the workflow package.",
        "From the selected app package directory in each checkout, run npm run build where a build script exists (otherwise the stock Next or generated Vite build command).",
        "Boot stock node server.js from the standalone artifact directory; from the migrated app package directory run npm start, then compare the same loopback route.",
        "Keep the custom launcher unchanged.",
      ],
    },
    bucket: "not-yet-supported", severity: "breaks-build",
    next: "Teach the manifest planner to recognize the proved standalone launcher rather than editing a generated manifest by hand.",
    verify: "Build each checkout first; compare the stock standalone launcher and migrated npm start on loopback, from their intended artifact and app directories.", rerun: false,
    rerunInstructions: "Replay the extended workflow in a fresh copy of the same original Next source. Keep the current migrated checkout as the comparison; its finalize-only retry does not replan scripts.",
  },
  "source-review": {
    bucket: "verify", severity: "review",
    next: "Review the migration flags for the listed source locations.",
    verify: "Run the relevant typecheck, build and route or browser comparison.", rerun: false,
  },
  "migration-stopped": {
    bucket: "verify", severity: "blocks-migration",
    next: "Review the failed workflow step and fix its prerequisite before retrying.",
    verify: "Run the workflow after fixing the failure, then check the reported routes.", rerun: true,
  },
} as const satisfies Record<string, Details>;
type Kind = keyof typeof details;

function issue(id: Kind, locations: readonly Location[], done: string, planned = false): Issue {
  const detail: Details = details[id];
  return { id, ...detail, locations: [...locations], done, rerunInstructions: detail.rerunInstructions ??
    (detail.rerun ? "Fix the prerequisite on the unchanged source tree, then rerun the workflow with the same app selection." :
      planned ? "No migration has been applied. Resolve this review item as needed, then run the workflow on the original source." :
        "Keep the written migration; run the suggested verification or the workflow's finalize-only retry, not a second full migration over the output.") };
}
function envSafeRoute(route: AppRouterFile): boolean {
  return route.slot === null && !route.segments.some(segment => ["intercept", "private"].includes(segment.kind));
}
function inventoryRoutes(routes: FromStep<AppRouterFile[]>, basePath = ""): Route[] {
  return routes.filter(route => route.kind === "page" || route.kind === "route").map(route => ({
    route: basePath + route.path, locations: [route.file],
    // Do not automatically send a GET to arbitrary app route handlers.
    samples: route.kind === "page" && envSafeRoute(route as AppRouterFile) ? sampleRoute(basePath + route.path) : [],
  }));
}

function reportKind(text: string): Kind {
  if (/The report path must be/.test(text)) return "report-path";
  if (/botid/i.test(text)) return "botid";
  if (/withSentryConfig|Sentry/i.test(text)) return "sentry-request-integration";
  if (/static.export|output may be/.test(text)) return "static-export";
  if (/multiple root layouts|renders outside/.test(text)) return "multiple-documents";
  if (/next\/root-params/.test(text)) return "root-params";
  if (/next\/dist\//.test(text)) return "private-next-import";
  if (/streaming notFound\(\)/.test(text)) return "streaming-not-found";
  if (/styled-jsx|style jsx/i.test(text)) return "styled-jsx";
  if (/script .*runs (?:a )?server\.js/.test(text)) return "standalone-launcher";
  if (/already exist where TanStack Start/.test(text)) return "output-conflict";
  if (/Next\.js 16 app router app|pick one Next\.js/.test(text)) return "select-app";
  if (/workspace.*(?:outside|root)/.test(text)) return "workspace-root";
  return "migration-stopped";
}

interface LegacyFlags {
  flagged: readonly FromStep<Flag>[];
  skipped: readonly FromStep<Flag>[];
  dropped: readonly { readonly key: string; readonly why: string }[];
  unknown: readonly string[];
  routes: number;
}

export function migratedNextReport(app: AppRouterApp, routeFiles: FromStep<AppRouterFile[]>, legacy: LegacyFlags, dryRun: boolean) {
  const migrated = `The workflow ${dryRun ? "planned" : "wrote"} ${legacy.routes} routes; the listed scope still needs verification.`;
  return buildReport({
    workflow, status: dryRun ? "planned" : "migrated", routes: inventoryRoutes(routeFiles),
    checks: [
      { id: "route-inventory", status: "passed" },
      dryRun ? { id: "migration-write", status: "unavailable", reason: "Dry run; no edits were applied to disk." } : { id: "migration-write", status: "passed" },
      { id: "build-and-http", status: "unavailable", reason: "Run the two builds and probe them separately." },
    ],
    issues: [
      ...routeFiles.filter(route => route.kind === "route" && /\.(mdx?|txt)$/.test(route.path)).map(route =>
        issue("markdown-response", [{ file: route.file, route: route.path }], migrated, dryRun)),
      ...legacy.flagged.map(({ file, line, why }) => issue(reportKind(why) === "migration-stopped" ? "source-review" : reportKind(why), [{ file, line }], migrated, dryRun)),
      ...legacy.skipped.map(({ file, line }) => issue("route-skipped", [{ file, line }], migrated, dryRun)),
      ...legacy.dropped.map(() => issue("next-config-option", [{ file: app.configFile ?? app.manifest }], migrated, dryRun)),
      ...legacy.unknown.map(() => issue("next-config-option", [{ file: app.configFile ?? app.manifest }], migrated, dryRun)),
    ],
  });
}

export function inspectNextReport(wanted: string | undefined, failure?: string): MigrationReport {
  const checks: Check[] = [];
  const issues: Issue[] = [];
  const routes: Route[] = [];
  const done = "Read-only checks ran; no app source edits were applied.";
  const add = (kind: Kind, places: readonly Location[] = []) => {
    issues.push(issue(kind, places, done, true));
  };
  const checked = <T>(id: string, run: () => T, kind: Kind, places: readonly Location[] = []): T | undefined => {
    try {
      const value = run();
      checks.push({ id, status: "passed" });
      return value;
    } catch {
      checks.push({ id, status: "failed", reason: "The check did not establish the required proof." });
      add(kind, places);
    }
  };
  const app = checked("app-selection", () => next().appRouterApp(wanted ?? undefined), "select-app");
  if (app) {
    const config = app.configFile ?? app.inheritedConfigFile;
    const at = [{ file: config ?? app.manifest }];
    const blockedOutputs = checked("output-inventory", () => startFilesTaken(app).taken, "output-conflict");
    if (blockedOutputs?.length) {
      add("output-conflict", blockedOutputs.map(file => ({ file })));
      checks.push({ id: "output-paths", status: "failed", reason: "The app already owns one or more migration output paths." });
    } else checks.push(blockedOutputs ? { id: "output-paths", status: "passed" } : { id: "output-paths", status: "unavailable", reason: "Output inventory failed." });
    checked("workspace-root", () => { if (workspaceChildWhy(app)) throw Error(); }, "workspace-root", [{ file: app.manifest }]);
    checked("typescript-paths", () => {
      if (readAppTsconfig(app)?.unresolved.length) throw Error();
    }, "source-review", [{ file: inApp(app, "tsconfig.json") }]);

    let basePath = "";
    checked("config-inventory", () => {
      if (!config) return;
      const root = parse({ text: files.read(config), path: config, language: "tsx" }).root();
      for (const node of root.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }, { kind: "call_expression" }] } })) {
        const arg = node.kind() === "call_expression"
          ? /^(require|import)$/.test(node.field("function")?.text() ?? "")
            ? node.field("arguments")?.children().find(child => child.isNamed() && child.kind() !== "comment")
            : null
          : node.field("source");
        if (stringValue(arg ?? null) === "botid/next/config") add("botid", [{ file: config, line: node.range().start.line + 1 }]);
      }
      const sentry = unreadSentryWrapper(root);
      if (sentry) add("sentry-request-integration", [{ file: config, line: sentry.range().start.line + 1 }]);
      const model = next().nextConfig(app);
      if (model?.kind !== "object") return;
      const members = new Set(model.members.map(({ start, end }) => `${start}:${end}`));
      for (const pair of root.findAll({ rule: { kind: "pair" } })) {
        const { start, end } = pair.range();
        if (!members.has(`${start.index}:${end.index}`)) continue;
        const key = decodedKey(pair) ?? pair.field("key")?.text();
        if (key === "output" && couldExport(pair.field("value"))) add("static-export", [{ file: config, line: start.line + 1 }]);
        const literal = key === "basePath" ? stringValue(pair.field("value")) : null;
        if (literal && /^\/[A-Za-z\d_/-]+$/.test(literal)) basePath = literal;
      }
    }, "request-conventions", at);
    // BotID/Sentry checks above are separate. Checking file ownership is still
    // useful when either integration is unsupported.
    checked("request-conventions", () => checkConventionSources(app, undefined, false), "request-conventions", at);

    const routeFiles = checked("route-inventory", () => next().appRouterFiles(app), "source-review", at);
    if (routeFiles) routes.push(...inventoryRoutes(routeFiles, basePath));
    const documents = checked("document-inventory", () => next().documentLayouts(app), "multiple-documents", at);
    const full = checked("migration-inventory", () => inventoryNextApp(app, { names: [], lockfiles: [] }), "source-review", at);
    if (routeFiles && documents) {
      if (full) {
        const plan = checked("route-plan", () => planFileRoutes(routeFiles, {
          app: app.dir, documentLayouts: documents, multipleDocuments: multipleDocuments(full, config ?? null),
        }), "multiple-documents", documents.map(file => ({ file })));
        if (plan) {
          for (const { file } of plan.skipped) add("route-skipped", [{ file }]);
          checked("root-params", () => planRootParams(full.sources, plan, routeFiles), "root-params", at);
        } else checks.push({ id: "root-params", status: "unavailable", reason: "No proved route plan." });
      } else checks.push({ id: "route-plan", status: "unavailable", reason: "Document and route paths are listed, but the full inventory did not succeed." });
    }

    // Independent source pass, even if config/layout planning refused.
    checked("source-review", () => {
      const sources = next().sourceFiles(app, { outside: [inApp(app, STAND_INS_DIR)] });
      for (const file of sources) {
        const text = files.read(file);
        if (!/next\/dist\/|<style\b/.test(text)) continue;
        const root = parse({ text, path: file, language: "tsx" }).root();
        for (const node of root.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) {
          if (stringValue(node.field("source"))?.startsWith("next/dist/"))
            add("private-next-import", [{ file, line: node.range().start.line + 1 }]);
        }
        for (const node of root.findAll({ rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }] } }))
          if (node.field("name")?.text() === "style" && node.children().some(attr => attr.kind() === "jsx_attribute" && attr.children().find(child => child.isNamed())?.text() === "jsx"))
            add("styled-jsx", [{ file, line: node.range().start.line + 1 }]);
      }
    }, "source-review", at);
  } else {
    for (const id of ["workspace-root", "output-paths", "request-conventions", "route-inventory", "route-plan", "root-params", "typescript-paths", "source-review"])
      checks.push({ id, status: "unavailable", reason: "No selected Next app." });
  }

  if (failure) {
    const kind = reportKind(failure);
    if (!issues.some(entry => entry.id === kind)) add(kind);
  }
  checks.push(
    { id: "physical-install-and-request-checks", status: "unavailable", reason: "This report pass does not install or execute the app or config." },
    { id: "generated-build-and-http", status: "unavailable", reason: "Requires an applied migration and two running builds." },
  );
  return buildReport({ workflow, status: failure || issues.some(entry => entry.severity === "blocks-migration") ? "refused" : "planned", issues, checks, routes });
}

export function checkReportDestination(value: string): string {
  const path = reportDestination(value);
  if (!path || /(?:^|\/)src\/start\/migration\.json$/.test(path) || pathExists(path))
    throw new Error("The report path must be a new relative JSON file inside the migration target, not the workflow marker");
  return path;
}

export function saveExplicitReport(path: string, report: FromStep<MigrationReport>) {
  commitChanges([createFile(checkReportDestination(path), JSON.stringify(report, null, 2) + "\n")]);
}

export function writeNextReport(app: AppRouterApp, report: FromStep<MigrationReport>, explicit: string | null) {
  const target = [inApp(app, STAND_INS_DIR + "/report.json"), inApp(app, STAND_INS_DIR + "/REPORT.md"), inApp(app, STAND_INS_DIR + "/probe.mjs")];
  const json = JSON.stringify(report, null, 2) + "\n";
  const sidecars = [json, renderReport(report as MigrationReport), probeScript];
  const extra = explicit && explicit !== target[0] ? checkReportDestination(explicit) : null;
  if (target.some(pathExists)) throw new Error("A migration report output path already exists");
  const marker = markerPath(app.dir);
  const text = files.read(marker);
  const data = JSON.parse(text) as { created: string[]; reportFingerprint?: string | null };
  data.reportFingerprint = fingerprint(JSON.stringify(report));
  data.created = [...new Set([...data.created, ...target])].sort();
  commitChanges([
    ...target.map((path, i) => createFile(path, sidecars[i]!)),
    ...(extra ? [createFile(extra, json)] : []),
    parse({ text, path: marker }).root().replace(JSON.stringify(data, null, 2) + "\n"),
  ]);
  return target;
}

export function existingNextReport(app: string | null, finalized: boolean): MigrationReport {
  if (app !== null) try {
    const marker = JSON.parse(files.read(markerPath(app))) as { reportFingerprint?: string };
    const report = JSON.parse(files.read(inApp({ dir: app }, STAND_INS_DIR + "/report.json"))) as MigrationReport;
    if (marker.reportFingerprint && marker.reportFingerprint === fingerprint(JSON.stringify(report)) &&
        report.schemaVersion === "1.0" && report.workflow === workflow && report.status === "migrated" &&
        Array.isArray(report.issues) && Array.isArray(report.routes) && Array.isArray(report.checks)) return report;
  } catch {
    // Old or damaged marker sidecars don't establish a source inventory.
  }
  return buildReport({ workflow, status: "migrated", issues: [], checks: [
    { id: "migration-marker", status: "passed", reason: finalized ? "Migration already recorded as finalized." : "Migration already written; only finalization can run." },
    { id: "source-route-inventory", status: "unavailable", reason: "This is an already migrated tree. Use its existing report.json for the original route inventory." },
    { id: "generated-build-and-http", status: "unavailable", reason: "Use the existing probe.mjs to check both running builds." },
  ] });
}
