import { parse } from "codemod/ast-grep";
import { createFile, files } from "codemod/files";
import { commitChanges } from "codemod/workflow";
import { next, stringValue, unreadSentryWrapper } from "@codemod-models/next-16";
import type { AppRouterApp, AppRouterFile, Flag } from "@codemod-models/next-16";
import {
  buildReport, renderReport, reportDestination, workflowOption,
} from "@codemod-models/migration-report";
import type { Check, Issue, Location, MigrationReport, WorkflowChange } from "@codemod-models/migration-report";
import {
  checkConventionSources, inventoryNextApp, startFilesTaken, UNPROVED_CONVENTION_OWNERSHIP,
  UnprovedConventionOwnership, workspaceChildWhy,
} from "./inspect.ts";
import { multipleDocuments } from "./multiple-documents.ts";
import { planFileRoutes, planRootParams } from "./route-plan.ts";
import { pathExists } from "./model-helpers.ts";
import { fingerprint, inApp, jsonFileText, markerPath, STAND_INS_DIR } from "./shared.ts";
import type { FromStep } from "./shared.ts";
import { readAppTsconfig } from "./test-config.ts";
import { couldExport, decodedKey, PLUGIN_SERVED_ROUTES, PROJECTED_CONFIG_METHOD, PUBLIC_NEXT_CONFIG_KEYS, readContentPlugins, readVersionSplits, UNREAD_CONFIG_SPREAD, UNVERIFIED_FUMADOCS_ENTRY, WORKSPACE_VERSION_SPLIT } from "./config.ts";
import type { ConfigFacts } from "./config.ts";
import { styledJsxPlan } from "./styled-jsx.ts";

const workflow = "next-16-to-tanstack-start-1";
interface Details {
  bucket: Issue["bucket"];
  severity: Issue["severity"];
  verify: string;
  appChange?: string;
  workflowChange?: WorkflowChange;
}
const details = {
  "report-path": {
    bucket: "app-specific", severity: "blocks-migration",
    verify: "Check the requested sidecar is not an existing project file or alias.",
    appChange: "The app source needs no rewrite. Use a new path such as compatibility.json; that already-supported argument leaves project files alone.",
  },
  "select-app": {
    appChange: "Expose the actual App Router entry in app/ or src/app/ with a visible package.json declaring Next.js 16. The supported source shape is a selectable App Router app in the target.",
    bucket: "app-specific", severity: "blocks-migration",
    verify: "Confirm its manifest, router directory, and package-manager workspace declaration are visible.",
  },
  "output-conflict": {
    appChange: "Move authored files that occupy the generated Start paths to a nonreserved directory and update their source imports. The workflow supports the original Next app once its target output paths are free.",
    bucket: "app-specific", severity: "blocks-migration",
    verify: "Check that the migration's output paths are free before rerunning.",
  },
  "workspace-root": {
    appChange: "Keep the app in its declared workspace with its root package-manager config and lockfile visible. Select the app from that root; no change to app behavior is required.",
    bucket: "app-specific", severity: "blocks-migration",
    verify: "Confirm the workspace manifest and lockfile are inside the target.",
  },
  "request-conventions": {
    appChange: "Keep one real proxy or middleware and one instrumentation entry, as ordinary readable files under the selected workspace. Statically readable Next convention paths already migrate.",
    bucket: "app-specific", severity: "blocks-migration",
    verify: "Check the request boundary and startup hooks on the stock build before changing frameworks.",
  },
  "convention-extension-ownership": {
    bucket: "not-yet-supported", severity: "blocks-migration",
    appChange: "Make the effective pageExtensions provable without changing the request boundary or startup hooks. The listed files are candidates, not evidence that Next runs all of them.",
    verify: "Observe which files run on the stock build, and verify the same allowed and denied requests and startup behavior after migration.",
  },
  botid: {
    appChange: "A source-authored Next proxy can replace the config adapter only if it enforces an independently verified equivalent protection. The supported source shape is one authored proxy. Unverified protection remains a blocker.",
    bucket: "app-specific", severity: "blocks-migration",
    verify: "Verify protected requests are rejected and approved requests still succeed.",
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
    verify: "Verify build artifact policy and the behavior of every request path used by the integration.",
  },
  "static-export": {
    workflowChange: {
      step: "Reject an unproved static-export deployment before writing",
      file: "migration/config.ts",
      extensionPoint: "couldExport / migrateNextConfig",
      model: "@codemod-models/next-16",
      fact: "getNextConfig(app).members and getRouteModuleInventory(app).generateStaticParams",
      recognize: "A proved effective output export and executable, fully enumerable static-parameter set.",
      emit: "Start prerender config containing every generated path and an artifact-only deployment.",
      parity: "Compare generated paths, document statuses and assets; refuse if any runtime or dynamic dependency is unproved.",
      fixture: "An export with one generated dynamic segment, one 404 and one static asset.",
      gates: ["Build stock Next static output and Start prerender", "Compare full on-disk URL inventory and bytes", "Refuse a generator that needs runtime state"],
    },
    bucket: "not-yet-supported", severity: "blocks-migration",
    verify: "Compare the stock export's generated routes, statuses, entry files, and assets.",
  },
  "multiple-documents": {
    workflowChange: {
      step: "Map each app router file to a TanStack Router route file",
      file: "migration/multiple-documents.ts",
      extensionPoint: "multipleDocuments",
      model: "@codemod-models/next-16",
      fact: "getAppRouterFiles, getDocumentLayouts and getRouteModuleInventory",
      recognize: "Each page maps to exactly one HTML/body shell with a proved guard and locale contract.",
      emit: "Route-owned Start document roots and full document navigations only when switching owners.",
      parity: "Match signed-out/signed-in and locale shell selection; refuse any overlapping or unproved ownership.",
      fixture: "Two route groups with independent literal shells, plus an unproved dynamic shell.",
      gates: ["Compare HTML and body attributes", "Check full-page transitions and protected URLs", "Assert the unsupported branch stops before writes"],
    },
    bucket: "not-yet-supported", severity: "blocks-migration",
    verify: "Compare each full document and navigation between groups, including locale and guard behavior.",
  },
  "root-params": {
    workflowChange: {
      step: "Check next/root-params imports and the root layout before writing",
      file: "migration/route-plan.ts",
      extensionPoint: "planRootParams",
      model: "@codemod-models/next-16",
      fact: "root layout ownership and getAppRouterFiles(app) params",
      recognize: "Proved dynamic params belonging to exactly one root owner for each route.",
      emit: "An equivalent parameter accessor scoped to that Start document and render.",
      parity: "Match serialized parameter values and their lifetime; refuse cross-owner ambiguity.",
      fixture: "Two requests with distinct locale/root parameters and a route whose root ancestry is ambiguous.",
      gates: ["Compare both parameter results", "Verify request isolation", "Assert ambiguity fails before writes"],
    },
    bucket: "not-yet-supported", severity: "blocks-migration",
    verify: "Request routes that exercise each root param and compare their values and output.",
  },
  "private-next-import": {
    appChange: "Replacing the private import with a supported public API can make the source portable. If the import is in a test, a framework-neutral test or a request to the same route is another source shape.",
    bucket: "app-specific", severity: "breaks-build",
    verify: "Run the affected tests and typecheck on the original and migrated app.",
  },
  "styled-jsx": {
    workflowChange: {
      step: "Write vite.config, app.config, server.ts and router.tsx from next.config",
      file: "migration/build-templates.ts",
      extensionPoint: "migration/styled-jsx.ts uses the Next compiler selection and emits the tested SWC pair through viteConfigText",
      model: "@codemod-models/styled-jsx-5",
      fact: "Style block, CSS template and registry shapes; Next compiler settings come from the Next model.",
      recognize: "Whether the remaining site can reach the transform or needs separate compiler or registry support.",
      emit: "Only lower the diagnostic once this shape has equivalent scoped styles and style timing.",
      parity: "Compare selector scope and when styles reach the head; keep unproved sites flagged.",
      fixture: "Two identically named classes in different styled-jsx scopes, plus a site flagged for manual review.",
      gates: ["Build both apps", "Compare head styles before hydration", "Verify browser styles across navigation"],
    },
    bucket: "not-yet-supported", severity: "changes-behavior",
    verify: "Compare styling before hydration and across client navigation.",
  },
  "streaming-not-found": {
    workflowChange: {
      step: "Rewrite each page, layout and route handler as a TanStack Router file route",
      file: "migration/route-output.ts",
      extensionPoint: "fileRoutes (diagnostic), emitServerPage and boundaries (emitted response and UI); see EXTENDING.md#verify-a-streaming-not-found-finding",
      model: "@codemod-models/next-16",
      fact: "getRouteModuleInventory and root layout suspension before a nested notFound",
      recognize: "A nested notFound behind an async document boundary where Next can commit 200 before it resolves.",
      emit: "Keep early not-found as a 404. If the shell is already committed, deliver the nested not-found boundary and its metadata without changing that status; retain the flag until both cases are proved.",
      parity: "Compare early and late not-found timing and ensure neither loses the boundary UI.",
      fixture: "A direct early 404 and an asynchronously suspended root whose nested page signals notFound.",
      gates: ["Build an early-404 fixture and a late nested-notFound fixture with stock Next and with the migration, and compare both", "Compare raw document status and final boundary UI on the reported route", "Verify no change to early 404"],
    },
    bucket: "not-yet-supported", severity: "changes-behavior",
    verify: "For an early missing URL and the reported route, compare raw document status and final not-found UI on separate stock/migrated loopback servers using EXTENDING.md#verify-a-streaming-not-found-finding. The report itself did not boot either app.",
  },
  "markdown-response": {
    bucket: "verify", severity: "review",
    verify: "Check that generated links, async component sections, and code blocks match; a 200 alone does not prove content parity.",
  },
  "text-route-response": {
    bucket: "verify", severity: "review",
    verify: "Compare status, Content-Type and raw text bytes for representative requests, including request variations that affect a dynamic handler.",
  },
  "metadata-flush-timing": {
    bucket: "verify", severity: "changes-behavior",
    appChange: "Source can isolate non-blocking metadata or body work behind an explicit async boundary when that preserves guard behavior.",
    verify: "Compare when response headers and the first HTML arrive, recovered metadata errors and the final body under the same suspended dependency.",
  },
  "server-action-boundary": {
    bucket: "verify", severity: "changes-behavior",
    appChange: "A handler exported from a module-level use server boundary can be mapped with its checks inside the handler. Any captured input made explicit still needs its original validation and authorization.",
    verify: "Check authenticated and unauthenticated calls, stale or tampered inputs, and forms with and without JavaScript. Compare action results and redirects.",
  },
  "server-action-proxy-scope": {
    bucket: "verify", severity: "review",
    appChange: "Authorization inside the source action can make caller-independent protections explicit without assuming that every page has the same proxy rule.",
    verify: "Exercise the action from each relevant page, with the same signed-in and signed-out sessions; compare each page's request policy.",
  },
  "runtime-file-input": {
    bucket: "verify", severity: "review",
    appChange: "An explicit bounded set of non-secret build assets or a deployment-provided input can make file availability independent of the source checkout.",
    verify: "Boot a copy of only .output and exercise the reader, including inputs selected at runtime. For MDX, compare generated response bytes as well as boot and status.",
  },
  "docker-deployment-input": {
    bucket: "verify", severity: "review",
    appChange: "The source Docker context and launch script can express which runtime artifact and files are copied without relying on an inferred shell chain.",
    verify: "Build the container, verify copied context files and runtime working directory, then check its configured command starts the built app.",
  },
  "retained-next-asset-url": {
    bucket: "verify", severity: "review",
    appChange: "Source references can describe the intended policy without assuming Next's built asset prefix when that does not change policy.",
    verify: "Compare the affected URL, cache or crawler rule on both deployed builds. For /robots.txt, compare its response bytes and the actual URLs the rule matches.",
  },
  "preferred-region": {
    bucket: "verify", severity: "review",
    appChange: "An explicit deployment-level region policy is an alternative when the platform can express the app's routing requirements.",
    verify: "Compare configured deployment placement and actual request execution on the intended target. A local 200 does not verify placement.",
  },
  "workspace-dependency-versions": {
    bucket: "verify", severity: "breaks-build",
    appChange: "Ignore the named dependencies in the workspace's one-version check, or move the other packages to the range written here. Lowering the range in the migrated app isn't an option the generated files were tested with.",
    verify: "Run the workspace's dependency check and a clean install with its install scripts on the migrated checkout.",
  },
  "fallback-rewrites": {
    bucket: "verify", severity: "changes-behavior",
    appChange: "Serve those paths with a catch-all route or proxy.ts.",
    verify: "Request an unmatched path covered by each fallback rule on both builds.",
  },
  "proxy-public-mount": {
    bucket: "verify", severity: "changes-behavior",
    appChange: "Give other mappings explicit public routes. For mappings with exceptions, use document navigation so the server can select the destination.",
    verify: "Compare the address, title and content after hydration, reload, client navigation and history changes, including missing pages and leaving the mount.",
  },
  "plugin-served-routes": {
    bucket: "verify", severity: "changes-behavior",
    appChange: "Checks proxy.ts made for these endpoints (a session, an origin, a redirect) can live in the endpoint's own handler or a front proxy; a method the endpoint must refuse can be refused there too.",
    verify: "On both builds, request each endpoint the plugin registers with its real method and with GET and OPTIONS, signed in and out: compare status, Allow, the next.config headers() the response carries and whatever proxy.ts added or refused.",
  },
  "route-skipped": {
    workflowChange: {
      step: "Map each app router file to a TanStack Router route file",
      file: "migration/route-plan.ts",
      extensionPoint: "planFileRoutes for source-to-target ownership (planSlots for a parallel route slot and its intercepting routes); emit only proved layouts and fallbacks via migration/route-output.ts fileRoutes (emitSlotModule for a slot)",
      model: "@codemod-models/next-16",
      fact: "AppRouterFile.segments and slot",
      recognize: "The reported Next route convention's exact matching and render semantics.",
      emit: "A Start route or local stand-in only after proving the same matcher and boundaries.",
      parity: "No silent deletion; keep the flag when equivalent routing is not proven.",
      fixture: "A source route using the reported convention with adjacent fallback and missing routes.",
      gates: ["Compare direct and client navigations", "Verify statuses and layout ownership", "Exercise unknown patterns as negative controls"],
    },
    bucket: "not-yet-supported", severity: "changes-behavior",
    verify: "Request affected URLs and check interception, fallthrough, status and visible UI.",
  },
  "parallel-slot-skipped": {
    workflowChange: {
      step: "Map each app router file to a TanStack Router route file",
      file: "migration/route-plan.ts",
      extensionPoint: "planSlots (which slots are carried, and why one is left out); migration/route-output.ts emitSlotModule and the layout emitters; stand-ins/slots.tsx renders the slot",
      model: "@codemod-models/next-16",
      fact: "AppRouterFile.segments and slot",
      recognize: "The file inside the slot that the plan doesn't carry, and what Next.js renders for it on a load, a navigation, Back and Forward.",
      emit: "The slot's pages in the layout route's -slots.tsx table, once the outlet shows the same thing at every step.",
      parity: "A slot is carried whole or left out whole; a slot that is partly carried would be quietly different.",
      fixture: "tests/tools/parallel-slots-fixture.mjs with the new file in a slot.",
      gates: ["Add steps to tests/tools/parallel-slots-parity.mjs that hold on Next.js first", "Keep a left-out control in tests/parallel-slots.test.ts"],
    },
    bucket: "not-yet-supported", severity: "changes-behavior",
    appChange: "The layout gets null for this slot, so what the slot rendered is missing from every page under the layout. Give the slot a shape the workflow carries and run it again: a layout beside the @folder that takes the slot as a prop, and inside the slot only pages (its own, or intercepting routes), a default, loading files and Client Component layouts. Otherwise render what the slot showed from a page or layout. The run's flagged list names the file that stopped it.",
    verify: "Open a page under the layout on both apps: the slot's content is on the original and missing on the migrated one.",
  },
  "intercepting-route-skipped": {
    bucket: "not-yet-supported", severity: "changes-behavior",
    appChange: "Links to the intercepted URL open that URL's own page, not the intercepting one over the current page. An intercepting route is carried inside a parallel route slot a layout takes as a prop (app/@modal/(.)photo/[id]/page.tsx with a default beside it): move it there and run the workflow again, or open that view from a page or layout.",
    verify: "Follow a link to the intercepted URL on both apps, then reload: the original shows the intercepting page first and the URL's own page after the reload.",
  },
  "parallel-slot-difference": {
    bucket: "verify", severity: "review",
    appChange: "The slot is carried, with one difference the run's flagged list spells out: a slot with no default renders nothing where Next.js answered 404 (add a default file), a slot page at a URL no page of the app serves is the 404 (add a page at that URL), and a slot page's metadata isn't merged into the document's (set it from the page under the slot).",
    verify: "Load and navigate to the listed slot page's URL on both apps and compare the status, the title and what the slot shows.",
  },
  "next-config-option": {
    bucket: "verify", severity: "review",
    verify: "Compare the affected build or runtime behavior against the stock app.",
  },
  "standalone-launcher": {
    workflowChange: {
      step: "Plan package.json: Next.js's dependencies and scripts replaced with TanStack Start's",
      file: "migration/manifests.ts",
      extensionPoint: "manifestPlan and migrateScript",
      model: "@codemod-models/next-16",
      fact: "getNextConfig(app)'s literal output member and absence of an authored server.js",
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
    verify: "Build each checkout first. Compare the stock standalone launcher with node .output/server/index.mjs from the migrated app directory. When adapting npm start, verify asset copies, working directory, environment and shutdown handling on loopback.",
  },
  "public-static-mime-proof": {
    bucket: "verify", severity: "changes-behavior",
    appChange: "In a fresh original Next checkout, install its locked dependencies using the repository's package manager, then rerun the migration. The installed Next 16 static adapter and compiled send bytes, not a manifest version, allow this proof. If the probe still cannot verify the adapter, compare MIME on the two builds; a migrated tree does not gain the profile during finalization.",
    verify: "Compare exact Content-Type for the listed public files on stock Next and the migrated production build, including HEAD and a supported Range request.",
  },
  "content-compiler-vite-proof": {
    bucket: "verify", severity: "breaks-build",
    appChange: "Install the source's locked dependencies in an original checkout. If fumadocs-mdx is a workspace package, build it and its workspace dependencies before rerunning. In a pnpm workspace, run pnpm --filter 'fumadocs-mdx...' run build from the root, or use the repository's documented workspace build command. A dependency that is installed but not built can still lack its exported Vite file.",
    verify: "Confirm the source checkout resolves a built fumadocs-mdx/vite ESM entry; after a fresh migration confirm vite.config uses the proved export and check Markdown routes on both production builds.",
  },
  "page-extensions-proof": {
    bucket: "verify", severity: "review",
    appChange: "Install and, for local workspace wrappers, build dependencies in the original checkout. Verify the wrapper's effective pageExtensions before rerunning; if the package remains unreadable through a workspace link, compare the original route and request-entry inventory explicitly.",
    verify: "Check Next's effective pageExtensions and compare its routes, proxy and instrumentation files to the migration inventory.",
  },
  "typescript-paths-proof": {
    bucket: "verify", severity: "breaks-build",
    appChange: "In the original source, install the locked config packages or restore readable workspace config links before rerunning. Check the effective TypeScript config and do not infer absent aliases from an unresolved extends chain.",
    verify: "Compare the effective source and target TypeScript paths, then typecheck and build the migrated app.",
  },
  "playwright-launcher": {
    bucket: "verify", severity: "breaks-build",
    appChange: "Keep setup steps and other servers. Replace the standalone launch and copy steps with node .output/server/index.mjs from the app directory.",
    verify: "Build the app, then run Playwright with its own webServer launcher.",
  },
  "form-replay-state": {
    bucket: "verify", severity: "changes-behavior",
    appChange: "Render the action result directly or handle changes without overwriting later edits.",
    verify: "Hold external scripts, submit, then release the scripts. Confirm the new result appears and that editing still works.",
  },
  "image-marker-collision": {
    bucket: "verify", severity: "changes-behavior",
    appChange: "Give the authored image query and its loader a distinct name before enabling the generated marker.",
    verify: "Check the authored import and the generated object import in a production build and tests.",
  },
  "jest-image-lookaround": {
    bucket: "verify", severity: "changes-behavior",
    appChange: "Use a query-aware moduleNameMapper entry before any fallback when the image mock should handle marked imports.",
    verify: "Check which Jest mapper wins for both an unmarked filename and its ?next-static-image form.",
  },
  "route-props-proof": {
    bucket: "verify", severity: "breaks-build",
    verify: "Typecheck the affected files without Next's generated declarations. Verify literal route keys, async parameter types and the named props of each layout.",
  },
  "source-dependencies": {
    bucket: "verify", severity: "review",
    appChange: "A separately prepared original checkout with dependencies present lets the planner inspect currently unresolved imports. The workflow itself performs no pre-write install.",
    verify: "The original and migrated builds and affected tests can verify whether the retained stand-ins preserved behavior.",
  },
  "remote-font-delivery": {
    bucket: "verify", severity: "changes-behavior",
    verify: "Compare fonts and browser requests on both production builds without relaxing the existing content security policy.",
    appChange: "Bundle authorized local font assets if the application must retain self-hosted delivery.",
  },
  "font-fallback-metrics": {
    bucket: "verify", severity: "changes-behavior",
    verify: "Compare text metrics and layout while the font is loading, not just after it loads.",
    appChange: "Supply an adjusted fallback face if text shifts in the migrated app.",
  },
  "source-review": {
    bucket: "verify", severity: "review",
    verify: "Run the relevant typecheck, build and route or browser comparison.",
  },
  "next-config-spread": {
    bucket: "verify", severity: "changes-behavior",
    verify: "Before deploying, build the original app and compare headers, redirects, rewrites and basePath in `.next/routes-manifest.json` with `app.config.ts`.",
    appChange: "Update app.config.ts with the settings the original spread actually used.",
  },
  "migration-stopped": {
    bucket: "verify", severity: "blocks-migration",
    verify: "The original failure identifies the blocked check; its prerequisites determine which verification is possible.",
  },
} as const satisfies Record<string, Details>;
type Kind = keyof typeof details;

const observed: Record<Kind, string> = {
  "report-path": "The explicit report destination was rejected.",
  "select-app": "The app selection did not establish an eligible Next 16 App Router app.",
  "output-conflict": "An existing file conflicts with a generated Start output path.",
  "workspace-root": "The selected target did not prove its owning workspace boundary.",
  "request-conventions": "An active config, request boundary or instrument entry could not be proved.",
  "convention-extension-ownership": "The effective pageExtensions could not be proved; the migration cannot identify the active request boundary or instrumentation file from the candidates.",
  botid: "The Next BotID adapter was detected; equivalent request enforcement was not proved.",
  "sentry-request-integration": "The Sentry wrapper has unproved request or build effects.",
  "static-export": "The source config can select static export; an equivalent artifact was not proved.",
  "multiple-documents": "The route plan did not prove its root document layout ownership.",
  "root-params": "The source root-parameter contract could not be proved for the route plan.",
  "private-next-import": "A source import refers to Next private internals.",
  "styled-jsx": "Scoped style transformation and head insertion were not verified.",
  "streaming-not-found": "A suspended document can commit its status before a not-found boundary resolves.",
  "markdown-response": "A Markdown-suffixed handler is present; Markdown expansion and body bytes were not compared.",
  "text-route-response": "A .txt route handler is present; its response bytes were not compared. The suffix does not prove Markdown rendering.",
  "metadata-flush-timing": "Dynamic metadata or layout guards can delay the first HTML flush relative to Next.",
  "server-action-boundary": "The source action shape requires verification; not all action invocations were translated.",
  "server-action-proxy-scope": "This action is shared by pages whose own request rules apply before the action.",
  "runtime-file-input": "A source module reads a file at runtime; its presence and content in a copied build were not established.",
  "docker-deployment-input": "A Docker context input or startup path may still refer to the source framework.",
  "retained-next-asset-url": "An untouched file retains a /_next/ URL or rule. Its effect on deployed Start assets is not verified.",
  "preferred-region": "The Next preferredRegion declaration has no proved equivalent in this Start route.",

  "workspace-dependency-versions": "The app's package.json now declares a dependency at another range than a package beside it in the workspace. A one-version-per-dependency check fails on that, and fails the install where an install script runs it.",
  "plugin-served-routes": "A config wrapper's endpoints are now served by its package's Vite plugin through Nitro, ahead of src/server.ts: next.config headers() reach them, but proxy.ts, redirects(), rewrites() and Next's route-handler method answers (405, automatic OPTIONS) do not.",
  "route-skipped": "The source route convention was not carried in the plan.",
  "parallel-slot-skipped": "A parallel route slot (an @folder) was left out whole: its layout gets null for it.",
  "intercepting-route-skipped": "An intercepting route was left out: links to the URL it intercepts open that URL's own page.",
  "parallel-slot-difference": "A parallel route slot was carried with one difference from Next.js.",
  "next-config-option": "A source config value or wrapper was left unmapped or unverified.",
  "standalone-launcher": "A launcher may reference Next's generated standalone entry.",
  "public-static-mime-proof": "The source static MIME contract was not established for these public HTML/JavaScript files. An applied migration without this proof uses the target's default MIME behavior here.",
  "content-compiler-vite-proof": "The config's Fumadocs MDX wrapper needs a proved Vite counterpart. An applied migration without this proof does not emit the Fumadocs Vite plugin; the build or MDX macros may fail.",
  "page-extensions-proof": "A config wrapper could not be inspected; default convention extensions were assumed and its full route inventory is not proved.",
  "typescript-paths-proof": "The app's TypeScript config extends could not all be read; inherited aliases are not established.",
  "playwright-launcher": "Playwright still starts the Next standalone build.",
  "form-replay-state": "A useState initializer can miss a useActionState result replayed after hydration.",
  "image-marker-collision": "An authored image query already uses the migration's ?next-static-image marker.",
  "jest-image-lookaround": "A Jest moduleNameMapper lookaround can match a marked image differently.",
  "route-props-proof": "The migration did not establish a safe replacement for one or more of Next's generated route prop declarations.",
  "source-dependencies": "One or more source imports were unresolved, so the plan retained conservative stand-ins.",
  "remote-font-delivery": "The emitted root route still requests a Google Fonts stylesheet from the browser.",
  "font-fallback-metrics": "The self-hosted Google font does not carry its Next.js size-adjusted fallback face.",
  "fallback-rewrites": "The migrated app does not apply next.config rewrites() fallback rules. URLs relying on them return 404.",
  "proxy-public-mount": "A direct proxy rewrite stripping a public page mount can hydrate at the original address. Changed queries, chains, other path substitutions and entering a mount from outside can still give a browser 404 or a different page.",
  "source-review": "A retained source diagnostic needs independent verification.",
  "next-config-spread": "The original and migrated config may give different option values.",
  "migration-stopped": "The run stopped and no specific report classification was established.",
};

const finalizedBehavior = "With a finalized src/start/migration.json, a new workflow run does not replan, reroute, or rewrite app files. An unfinalized marker permits finalization only after path, file-existence, and package-manager config checks. Config drift can stop that run; it may format generated files but it does not redo source rewrites.";
function issue(id: Kind, locations: readonly Location[], done: string, status: "refused" | "planned" | "migrated", marker?: string): Issue {
  const detail: Details = details[id];
  const where = locations.map(({ file, line }) => file + (line ? ":" + line : "")).join(", ") || "selected source workspace";
  const options: Issue["options"][number][] = [];
  if (id === "report-path") options.push({
    kind: "param", what: "Use a new target-relative path with --param report=compatibility.json, or omit the explicit sidecar.",
    where: "Codemod command from the target workspace", tradeoffs: ["An explicit sidecar creates only that file; an existing destination is not overwritten."],
  });
  else if (id === "select-app" || id === "workspace-root") options.push({
    kind: "param", what: "Set -t to the workspace root and select an existing app with --param app=<workspace-relative-directory>.",
    where: "Codemod command and the existing workspace manifests", tradeoffs: ["The parameter selects scope; it does not relax eligibility or rewrite workspace boundaries."],
  });
  if (detail.appChange && id !== "report-path") options.push({
    kind: "app", what: detail.appChange, where,
    tradeoffs: [status === "migrated" ? "Works from original Next source; a fresh migration would produce a separate output." : "The original Next app needs its own behavior checks after a source change."],
  });
  if (detail.workflowChange) options.push(workflowOption(detail.workflowChange));
  if (status === "migrated") {
    const markerFile = marker ?? "src/start/migration.json";
    options.push({
      kind: "app", what: "If verification identifies a difference, edit the affected migrated app output directly.",
      where: `Migrated app; ${markerFile} records written and created paths. Source locations may no longer exist in the output.`,
      tradeoffs: ["The change is local to this checkout. Fresh generation from Next source will not contain it automatically.", finalizedBehavior],
    }, {
      kind: "workflow", what: "If verification identifies a difference, a source change or local workflow fork can generate a separate migrated checkout.",
      where: `Original source checkout corresponding to ${markerFile}; the standard marker does not record its source commit.`,
      tradeoffs: ["Fresh generation is reproducible when the input revision is known. Previous output edits are not incorporated automatically."],
    });
  }
  return {
    id, bucket: detail.bucket, severity: detail.severity, locations: [...locations], done: done + " " + observed[id], options, verify: detail.verify,
    rerun: { behavior: status === "migrated" ? finalizedBehavior : status === "planned" ?
      "This plan did not write app source. A normal run on the same source replans from its current files." :
      "This refusal did not write app source. A normal run on the same source rechecks the conditions; it does not resume completed writes." },
  };
}

function reportKind(text: string, file = ""): Kind {
  if (/package\.json script .* invokes this launcher, which still references Next\.js build output\./.test(text))
    return "standalone-launcher";
  // route-plan.ts planSlots and route-output.ts fileRoutes start every slot flag with these.
  if (/^parallel route slot @\S+ isn't migrated/.test(text)) return "parallel-slot-skipped";
  if (text.startsWith("intercepting route for ")) return "intercepting-route-skipped";
  if (text.startsWith("parallel route slot @")) return "parallel-slot-difference";
  if (text.startsWith("Start can await dynamic head or layout guards")) return "metadata-flush-timing";
  if (text.startsWith("server actions here are part of ")) return "server-action-proxy-scope";
  if (text.startsWith("inline server action") || /only async functions can be server actions/.test(text)) return "server-action-boundary";
  if (text.startsWith("still refers to /_next/; review URLs and cache rules")) return "retained-next-asset-url";
  if (text.startsWith("runtime file read:")) return "runtime-file-input";
  if (text.startsWith("next.config's rewrites() returns `fallback` rules:")) return "fallback-rewrites";
  if (text.startsWith("Check this proxy rewrite in the browser:")) return "proxy-public-mount";
  if (text.startsWith(PLUGIN_SERVED_ROUTES)) return "plugin-served-routes";
  if (text.startsWith(WORKSPACE_VERSION_SPLIT)) return "workspace-dependency-versions";
  if (text.startsWith(UNREAD_CONFIG_SPREAD) || text.startsWith(PROJECTED_CONFIG_METHOD)) return "next-config-spread";
  if (/^export const preferredRegion(?:[: ]|$)/.test(text)) return "preferred-region";
  if (/(?:^|\/)(?:Dockerfile(?:\.[^/]+)?|[^/]+\.Dockerfile)$/.test(file)) return "docker-deployment-input";
  if (/^(?:[^\n]+ launches this script; it still starts Next's standalone server|copies [^\n]+, which the migration removed; update the Docker build context inputs)/.test(text)) return "docker-deployment-input";
  if (/The report path must be/.test(text)) return "report-path";
  if (text.includes(UNPROVED_CONVENTION_OWNERSHIP)) return "convention-extension-ownership";
  if (/botid/i.test(text)) return "botid";
  if (/withSentryConfig|Sentry/i.test(text)) return "sentry-request-integration";
  if (/static.export|output may be/.test(text)) return "static-export";
  if (/multiple root layouts|renders outside/.test(text)) return "multiple-documents";
  if (/next\/root-params/.test(text)) return "root-params";
  if (text.includes(UNVERIFIED_FUMADOCS_ENTRY)) return "content-compiler-vite-proof";
  if (/tsconfig extends could not be resolved/.test(text)) return "typescript-paths-proof";
  if (text.startsWith("Playwright webServer runs Next's standalone server.")) return "playwright-launcher";
  if (text.startsWith("This useState initializer reads a useActionState result.")) return "form-replay-state";
  if (text.startsWith("The authored image request ")) return "image-marker-collision";
  if (text.startsWith("This Jest moduleNameMapper lookaround")) return "jest-image-lookaround";
  if (text.startsWith("Next typegen reference:") ||
    /^(PageProps|LayoutProps|RouteContext): Next's generated route type is not replaced/.test(text)) return "route-props-proof";
  if (/default pageExtensions were assumed/.test(text)) return "page-extensions-proof";
  if (/what tests load is unknown/.test(text)) return "source-dependencies";
  if (text.startsWith("Geist loads from Google Fonts:")) return "remote-font-delivery";
  if (text.includes("adjusted fallback metrics")) return "font-fallback-metrics";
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

/** Limit the proof to source-owned public file kinds the runtime profile actually handles. */
export function publicMimeLocations(app: AppRouterApp): Location[] {
  const prefix = inApp(app, "public") + "/";
  return (files.list as (glob: string, options: { includeIgnored: true }) => string[])(prefix + "**/*", { includeIgnored: true })
    .filter(path => path.startsWith(prefix) && /\.(?:html|js)$/i.test(path) && !path.slice(prefix.length).startsWith("_next/static/"))
    .map(file => ({ file }));
}

function contentCompilerLocations(config: string, plugins: readonly NonNullable<ConfigFacts["contentPlugins"]>[number][]): Location[] {
  return plugins.filter(plugin => plugin.source === "fumadocs-mdx" && plugin.why === UNVERIFIED_FUMADOCS_ENTRY)
    .map(plugin => ({ file: config, line: plugin.line }));
}

export function nextReportPaths(app: Pick<AppRouterApp, "dir">): [string, string] {
  return [inApp(app, STAND_INS_DIR + "/report.json"), inApp(app, STAND_INS_DIR + "/REPORT.md")];
}

export function migratedNextReport(app: AppRouterApp, routeFiles: FromStep<AppRouterFile[]>, legacy: LegacyFlags, dryRun: boolean, proofs: {
  compression?: ConfigFacts["compression"];
  hasResponseHeaders?: boolean;
  hasManifest?: boolean;
  publicMime: boolean;
  publicMimeFiles: readonly Location[];
  contentPlugins?: readonly NonNullable<ConfigFacts["contentPlugins"]>[number][];
}) {
  const status = dryRun ? "planned" : "migrated";
  const marker = dryRun ? undefined : markerPath(app.dir);
  const attachRoute = ({ file, line }: { readonly file: string; readonly line?: number }) => {
    const route = routeFiles.find(candidate => candidate.file === file)?.path ??
      (file === inApp(app, "public/robots.txt") ? "/robots.txt" : undefined);
    return { file, line, ...(route ? { route } : {}) };
  };
  const migrated = `The workflow ${dryRun ? "planned" : "wrote"} ${legacy.routes} routes; the listed scope still needs verification.`;
  const config = app.configFile ?? app.inheritedConfigFile ?? app.manifest;
  const compression = proofs.compression ?? (app.configFile || app.inheritedConfigFile ? "unknown" : "default");
  const compressionAdvice = compression === "disabled"
    ? "Preserve compress: false at the origin (nginx: gzip off); do not change any existing CDN policy."
    : [
        compression === "unknown" ? "Verify the effective compress value first. Leave origin gzip off for compress: false." : "",
        "If Next compressed your responses, self-hosted pages and JS/CSS are no longer compressed by default. If nothing in front already compresses them, use one reverse proxy or CDN.",
        compression === "unknown" ? "" : "For HTML with nginx, consider: gzip on; gzip_vary on; proxy_buffering off;",
        "Nitro's compressPublicAssets can precompress JS/CSS, not dynamic pages. Check Vary on identity responses and missing ETag on 304.",
      ].filter(Boolean).join(" ");
  const mime = proofs.publicMimeFiles;
  const content = contentCompilerLocations(config, proofs.contentPlugins ?? []);
  const configIssue = (key: string) => {
    const result = issue("next-config-option", [{ file: config }], migrated, status, marker);
    if (PUBLIC_NEXT_CONFIG_KEYS.has(key)) {
      result.done += ` Unmapped Next config key: ${key}.`;
      result.options.push(workflowOption({
        step: "Write vite.config, app.config, server.ts and router.tsx from next.config",
        file: "migration/config.ts",
        extensionPoint: "migrateNextConfig",
        model: "@codemod-models/next-16",
        fact: `next().getNextConfig(app).members: effective ${key} member`,
        recognize: `The effective ${key} member from a proved config; only independently understood keys and expressions.`,
        emit: "A target configuration or stand-in only if the source effect and its target equivalent are both proved.",
        parity: "The finding remains if a member has unresolved input, or a behaviorful effect lacks an exact target equivalent.",
        fixture: `One supported literal ${key} case, plus dependent or unsupported members with the finding retained.`,
        gates: ["Compare production build and HTTP behavior on both frameworks", "Assert the unresolved control remains reported"],
      }));
    }
    return result;
  };
  const unresolvedTsPaths = legacy.flagged.some(({ why }) => reportKind(why) === "typescript-paths-proof");
  const contentProved = proofs.contentPlugins?.some(plugin => plugin.source === "fumadocs-mdx" && plugin.expression);

  return buildReport({
    workflow, status, ...(marker ? { source: { marker } } : {}),
    checks: [
      { id: "response-compression", status: "unavailable", reason: `${compressionAdvice} Check streamed HTML, event delivery, Content-Encoding, Vary and validators in production.` },
      ...(proofs.hasResponseHeaders ? [{
        id: "early-response-headers", status: "unavailable" as const,
        reason: "A server rejection before the app runs can bypass next.config headers(). Compare security and privacy headers on errors including TRACE, redirects and OPTIONS. Enforce required headers on early responses at the reverse proxy too.",
      }] : []),
      ...(proofs.hasManifest ? [{
        id: "web-manifest", status: "unavailable" as const,
        reason: "Verify the document links to the web manifest, including under nested or multiple root layouts. For the manifest route compare Cache-Control on GET/HEAD, OPTIONS and unsupported methods. Set an explicit cache policy appropriate to the content; never share personalized responses.",
      }] : []),
      { id: "route-inventory", status: "passed" },
      dryRun ? { id: "migration-write", status: "unavailable", reason: "Dry run; no edits were applied to disk." } : { id: "migration-write", status: "passed" },
      { id: "source-install", status: "unavailable", reason: "Only already-present dependencies were read during planning; installations occur only during post-write finalization." },
      ...(mime.length ? proofs.publicMime ? [{ id: "public-static-mime", status: "passed" as const }] :
        [{ id: "public-static-mime", status: "unavailable" as const, reason: "The app-resolved installed Next static adapter and send bytes could not be verified." }] : []),
      ...(content.length ? [{ id: "content-compiler-vite", status: "unavailable" as const, reason: "The required Fumadocs Vite export could not be verified without a resolvable built package entry." }] :
        contentProved ? [{ id: "content-compiler-vite", status: "passed" as const }] : []),
      ...(unresolvedTsPaths ? [{ id: "typescript-paths", status: "unavailable" as const, reason: "One or more source TypeScript extends could not be read; inherited aliases are not established." }] : []),
      { id: "build-and-http", status: "unavailable", reason: "Stock and migrated builds and HTTP were not executed by this report." },
    ],
    issues: [
      ...(!proofs.publicMime && mime.length ? [issue("public-static-mime-proof", mime, migrated, status, marker)] : []),
      ...(content.length ? [issue("content-compiler-vite-proof", content, migrated, status, marker)] : []),
      ...routeFiles.filter(route => route.kind === "route" && /\.(mdx?|txt)$/.test(route.path)).map(route =>
        issue(route.path.endsWith(".txt") ? "text-route-response" : "markdown-response",
          [{ file: route.file, route: route.path }], migrated, status, marker)),
      ...legacy.flagged.map(({ file, line, why }) => {
        const kind = reportKind(why, file);
        const result = issue(kind === "migration-stopped" ? "source-review" : kind, [attachRoute({ file, line })], migrated, status, marker);
        if (kind === "route-props-proof") result.done += ` ${why}`;
        // The flag is built from identifiers and setting names, not source expressions or their values.
        if (kind === "next-config-spread") result.done += ` ${why}.`;
        // Which plugin: the migration's own wrapper-to-plugin mapping, never text from the app.
        const plugin = kind === "plugin-served-routes" ? /; the (\S+) plugin now registers/.exec(why)?.[1] : undefined;
        if (plugin) result.done += ` Plugin: ${plugin}; its paths are the plugin's own and were not read.`;
        // Which dependencies and which packages: the names are in the flag, and belong in the report itself.
        const splits = kind === "workspace-dependency-versions" ? readVersionSplits(why) : [];
        if (splits.length) {
          const pairs = splits.flatMap((split) => split.others.map((other) => ({ ...split, other })));
          result.done += ` ${pairs.map(({ name, range, other }) => `${name}: ${file} declares ${range}, ${other.manifest} declares ${other.range}.`).join(" ")}`;
          for (const manifest of new Set(pairs.map(({ other }) => other.manifest)))
            if (!result.locations.some((location) => location.file === manifest)) result.locations.push({ file: manifest });
          const names = [...new Set(splits.map((split) => split.name))].join(", ");
          const option = result.options.find((candidate) => candidate.what === details["workspace-dependency-versions"].appChange);
          if (option) {
            option.what = `Ignore ${names} in the workspace's one-version check, or align the other package: ${pairs.map(({ name, range, other }) => `set ${name} to ${range} in ${other.manifest}`).join("; ")} (only if that package works with it). Lowering the range in ${file} isn't an option the generated files were tested with.`;
            option.where = [file, ...new Set(pairs.map(({ other }) => other.manifest))].join(", ");
          }
        }
        return result;
      }),
      ...legacy.skipped.map(({ file, line }) => issue("route-skipped", [attachRoute({ file, line })], migrated, status, marker)),
      ...legacy.dropped.filter(({ why }) => !content.length || !why.includes(UNVERIFIED_FUMADOCS_ENTRY))
        .map(({ key }) => configIssue(key)),
      ...legacy.unknown.map(configIssue),
    ],
  });
}

export function inspectNextReport(wanted: string | undefined, failure?: string): MigrationReport {
  const checks: Check[] = [];
  const issues: Issue[] = [];
  const done = "Read-only checks ran; no app source edits were applied.";
  const findings: { kind: Kind; locations: readonly Location[] }[] = [];
  const add = (kind: Kind, places: readonly Location[] = []) => {
    findings.push({ kind, locations: places });
  };
  const checked = <T>(id: string, run: () => T, kind: Kind, places: readonly Location[] = []): T | undefined => {
    try {
      const value = run();
      checks.push({ id, status: "passed" });
      return value;
    } catch (error) {
      checks.push({ id, status: "failed", reason: "The check did not establish the required proof." });
      if (error instanceof UnprovedConventionOwnership) {
        const { file, line } = error.config;
        add("convention-extension-ownership", [{ file, line }, ...error.candidates.map(file => ({ file }))]);
      } else add(kind, places);
    }
  };
  const app = checked("app-selection", () => next().getAppRouterApp(wanted ?? undefined), "select-app");
  if (app) {
    const config = app.configFile ?? app.inheritedConfigFile;
    const at = [{ file: config ?? app.manifest }];
    const blockedOutputs = checked("output-inventory", () => startFilesTaken(app).taken, "output-conflict");
    if (blockedOutputs?.length) {
      add("output-conflict", blockedOutputs.map(file => ({ file })));
      checks.push({ id: "output-paths", status: "failed", reason: "The app already owns one or more migration output paths." });
    } else checks.push(blockedOutputs ? { id: "output-paths", status: "passed" } : { id: "output-paths", status: "unavailable", reason: "Output inventory failed." });
    checked("workspace-root", () => { if (workspaceChildWhy(app)) throw Error(); }, "workspace-root", [{ file: app.manifest }]);
    const assumed = app.pageExtensionsAssumed;
    if (assumed) add("page-extensions-proof", [{ file: assumed.file, line: assumed.line }]);
    const mime = publicMimeLocations(app);
    if (mime.length) {
      add("public-static-mime-proof", mime);
      checks.push({ id: "public-static-mime", status: "unavailable", reason: "Read-only report does not probe installed source packages; verify the app-resolved static adapter during a migration of prepared source." });
    }
    const typeConfigFile = ["tsconfig.json", "jsconfig.json"].map(file => inApp(app, file)).find(pathExists);
    try {
      if (readAppTsconfig(app)?.unresolved.length) throw Error();
      checks.push({ id: "typescript-paths", status: "passed" });
    } catch {
      checks.push({ id: "typescript-paths", status: "unavailable", reason: "One or more source TypeScript extends could not be read; inherited aliases are not established." });
      add("typescript-paths-proof", [{ file: typeConfigFile ?? inApp(app, "tsconfig.json") }]);
    }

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
      const model = next().getNextConfig(app);
      if (model?.kind !== "object") return;
      // Reuse the same wrapper binding and option proof as actual migration.
      // Report-only deliberately never starts the installed Vite entry probe.
      const content = contentCompilerLocations(config, readContentPlugins(root, model.wrappers, "unverified", config));
      if (content.length) {
        add("content-compiler-vite-proof", content);
        checks.push({ id: "content-compiler-vite", status: "unavailable", reason: "Read-only report does not probe installed source packages; the Fumadocs Vite entry has not been checked." });
      }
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

    const routeFiles = checked("route-inventory", () => next().getAppRouterFiles(app), "source-review", at);

    const documents = checked("document-inventory", () => next().getDocumentLayouts(app), "multiple-documents", at);
    const full = checked("migration-inventory", () => inventoryNextApp(app, { names: [], lockfiles: [] }), "source-review", at);
    if (routeFiles && documents) {
      if (full) {
        const plan = checked("route-plan", () => planFileRoutes(routeFiles, {
          app: app.dir, documentLayouts: documents, multipleDocuments: multipleDocuments(full, config ?? null),
        }), "multiple-documents", documents.map(file => ({ file })));
        if (plan) {
          for (const { file } of plan.skipped) {
            const route = routeFiles.find(candidate => candidate.file === file)?.path;
            add("route-skipped", [{ file, ...(route ? { route: basePath + route } : {}) }]);
          }
          for (const { file, why } of [...(plan.slotFlags ?? []), ...plan.interceptions]) {
            const route = routeFiles.find(candidate => candidate.file === file)?.path;
            add(reportKind(why, file), [{ file, ...(route ? { route: basePath + route } : {}) }]);
          }
          checked("root-params", () => planRootParams(full.sources, plan, routeFiles), "root-params", at);
        } else checks.push({ id: "root-params", status: "unavailable", reason: "No proved route plan." });
      } else checks.push({ id: "route-plan", status: "unavailable", reason: "Document and route paths are listed, but the full inventory did not succeed." });
    }

    // Independent source pass, even if config/layout planning refused.
    checked("source-review", () => {
      const sources = next().getSourceFiles(app, { outside: [inApp(app, STAND_INS_DIR)] });
      for (const file of sources) {
        const text = files.read(file);
        if (!text.includes("next/dist/")) continue;
        const root = parse({ text, path: file, language: "tsx" }).root();
        for (const node of root.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) {
          if (stringValue(node.field("source"))?.startsWith("next/dist/"))
            add("private-next-import", [{ file, line: node.range().start.line + 1 }]);
        }
      }
      const styleSources = full?.styleSources ?? next().getStyleSources(app, [inApp(app, STAND_INS_DIR)]);
      for (const { file, line } of styledJsxPlan(app, styleSources, new Set(documents ?? [])).flagged)
        add("styled-jsx", [{ file, line }]);
    }, "source-review", at);
  } else {
    for (const id of ["workspace-root", "output-paths", "request-conventions", "route-inventory", "route-plan", "root-params", "typescript-paths", "source-review"])
      checks.push({ id, status: "unavailable", reason: "No selected Next app." });
  }

  if (failure) {
    const kind = reportKind(failure);
    if (!findings.some(entry => entry.kind === kind)) add(kind);
  }
  checks.push(
    { id: "physical-install-and-request-checks", status: "unavailable", reason: "This read-only report does not install or execute the app or config; a separately prepared original checkout can provide dependencies." },
    { id: "generated-build-and-http", status: "unavailable", reason: "Requires an applied migration and two running builds." },
  );
  const status = failure || findings.some(entry => details[entry.kind].severity === "blocks-migration") ? "refused" : "planned";
  issues.push(...findings.map(({ kind, locations }) => issue(kind, locations, done, status)));
  return buildReport({ workflow, status, issues, checks });
}

export function checkReportDestination(value: string): string {
  const path = reportDestination(value);
  if (!path || /(?:^|\/)src\/start\/migration\.json$/.test(path) || pathExists(path))
    throw new Error("The report path must be a new relative JSON file inside the migration target, not the workflow marker");
  return path;
}

export function saveExplicitReport(path: string, report: FromStep<MigrationReport>) {
  commitChanges([createFile(checkReportDestination(path), jsonFileText(report))]);
}

export function writeNextReport(app: AppRouterApp, report: FromStep<MigrationReport>, explicit: string | null) {
  const target = nextReportPaths(app);
  const json = jsonFileText(report);
  const sidecars = [json, renderReport(report as MigrationReport)];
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
    parse({ text, path: marker }).root().replace(jsonFileText(data)),
  ]);
  return target;
}

export function existingNextReport(app: string | null, finalized: boolean): MigrationReport {
  if (app !== null) try {
    const marker = JSON.parse(files.read(markerPath(app))) as { reportFingerprint?: string };
    const report = JSON.parse(files.read(inApp({ dir: app }, STAND_INS_DIR + "/report.json"))) as MigrationReport;
    if (marker.reportFingerprint && marker.reportFingerprint === fingerprint(JSON.stringify(report)) &&
        report.schemaVersion === "2.0" && report.workflow === workflow && report.status === "migrated" &&
        Array.isArray(report.issues) && Array.isArray(report.checks)) return report;
  } catch {
    // Old or damaged marker sidecars don't establish a source inventory.
  }
  return buildReport({ workflow, status: "migrated", ...(app !== null ? { source: { marker: markerPath(app) } } : {}), issues: [], checks: [
    { id: "migration-marker", status: "passed", reason: finalized ? "Migration already recorded as finalized." : "Migration already written; only finalization can run." },
    { id: "prior-v2-report", status: "unavailable", reason: "This is an already migrated tree and its v2 report was not found or verified. The source is not replanned." },
    { id: "generated-build-and-http", status: "unavailable", reason: "This invocation did not execute paired builds or HTTP checks." },
  ] });
}
