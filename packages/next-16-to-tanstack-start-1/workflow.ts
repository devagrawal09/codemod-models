import { parse, type Edit, type SgNode } from "codemod/ast-grep";
import { ensureImport, insertAfter, remove, replace } from "codemod/ast-edit";
import { dependencies, dependencyGraph } from "codemod/deps";
import { createFile, deleteFile, files } from "codemod/files";
import {
  dataflow,
  symbols,
  types,
} from "codemod/semantic";
import {
  choose,
  commitChanges,
  forEachFile,
  shell,
  step,
  type CommitChange,
} from "codemod/workflow";
import { docker, type Dockerfile, type Rewritten } from "@codemod-models/docker-1";
import {
  FORBIDDEN_RUNTIME_PATH,
  accessedProperty,
  identifierName,
  next,
  propertyName,
  readPageExtensions,
  rootLockfiles,
  stringValue,
  type AppRouterApp as NextApp,
  type AppRouterFile,
  type Flag,
  type FontCall,
  type FontOptions as NextFontOptions,
  type FontScan,
  type ImageFile,
  type InlinedRead,
  type RuntimeAssetRead,
  type MetadataFile,
  type NextConfigObject,
  type PagesApiRoute,
  type RouteModule as RouteModuleFacts,
  type Segment,
} from "@codemod-models/next-16";
import { CONFIG_NAMES, UNSUPPORTED_CONFIG_NAMES } from "@codemod-models/next-16/config-names";
import { tanstackReactRouter } from "@codemod-models/tanstack-react-router-1";
import { PACKAGE as ROUTER_PACKAGE } from "@codemod-models/tanstack-react-router-1/adapter";
import {
  tanstackReactStart,
  type ServerFnCode,
} from "@codemod-models/tanstack-react-start-1";
import { MODULES as START_MODULES } from "@codemod-models/tanstack-react-start-1/adapter";
import {
  ROOT_ROUTE_FILE,
  ROOT_ROUTE_ID,
  ROUTES_DIR,
  toOfId,
  type RouteOption,
} from "@codemod-models/tanstack-router-1";
import { STAND_IN_FILES } from "./stand-ins.generated.ts";
import { jestSetup, plainJestSetup, JEST_CONFIG_TYPES, JEST_NODE_WEB_PLATFORM, JEST_RESOLVER, JEST_WEB_PLATFORM, PLAIN_JEST_RESOLVER, PLAIN_JEST_TYPES } from "./jest-setup.ts";
import { plainJestPlan } from "./jest-plain-plan.ts";
import { importSortOutcome, SORT_WRITTEN_IMPORTS } from "./sort-imports.ts";
import { effectiveTsconfig, tsconfigRelative } from "./tsconfig-paths.ts";

type Params = {
  /** The app's directory. Default: the target's only app router app; with several, the run asks. */
  app?: string;
  /** Default true: install dependencies from the lockfile first, so what tests import resolves. */
  install?: boolean;
  /** Default true: refresh the lockfile, format what was written and check a frozen install. */
  finalize?: boolean;
  /** Default true: apply the project's configured simple-import-sort rule to written files. */
  sortImports?: boolean;
  acceptConfigChanges?: boolean;
  /**
   * Default false: installs skip lifecycle scripts (preinstall, install, postinstall, prepare), which
   * can write files or reach databases; the run lists the ones it skipped. true runs them.
   */
  lifecycleScripts?: boolean;
};

/**
 * Moves one Next.js 16 app router app to TanStack Start. It finds the app (it asks when the
 * target has several; `--param app=<dir>` picks one), installs dependencies from the lockfile
 * first (`--param install=false` skips that), and after the migration refreshes the lockfile,
 * formats what was written and checks a frozen install (`--param finalize=false` skips that).
 *
 * The models know one framework each: `next()` reads the app, `tanstackReactRouter()` and
 * `tanstackReactStart()` (the React adapters of the Router and Start models) know how routes, server functions and the build are written, `docker()` reads
 * and rewrites Dockerfiles. Everything that maps one onto the other is in this file, below the
 * steps: nothing is written until "Write every planned change and update package.json's dependencies and scripts".
 */
export default async function nextToTanStackStart({
  params,
}: {
  params: Params;
}) {
  // A second run, or a run on an app this workflow already moved: say so and stop, writing nothing.
  const wantedDir = params.app?.replace(/^\.\/|\/$/g, "") || null;
  const { apps, manifestFlags } = await step("List the Next.js 16 app router apps in the target", () =>
    inventoryAppManifests(wantedDir),
  );
  // Without --param app, a migrated app is checked for too: the next run must not quietly move on
  // to another Next.js app of the repository.
  if (wantedDir === null || !apps.includes(wantedDir)) {
    const moved = await step(
      "Look for apps this workflow already moved to TanStack Start",
      () => {
        const all = migrationMarkers();
        const found = all.filter(
          (marker) => wantedDir === null || marker.dir === wantedDir,
        );
        // A marker that can't be trusted stops the run here, before any install, with how to repair it.
        const bad = found.find((marker) => marker.problem);
        if (bad) throw new Error(bad.problem!);
        const unfinished = found.filter((marker) => !marker.finalized);
        if (unfinished.length > 1 && params.finalize !== false)
          throw new Error(
            `${unfinished.length} migrations are written but not finalized: ${unfinished.map((m) => m.app).join(", ")}. Finish one at a time: run again with --param app=${unfinished[0]!.app} (and --allow-dirty, since the tree holds the migrations' changes).`,
          );
        // No marker, but the stand-ins this workflow writes: a marker deleted or lost.
        const orphans = !found.length && !apps.length ? orphanedMigrations() : [];
        if (orphans.length)
          throw new Error(
            `${orphans.join(", ")} has the stand-ins this workflow writes (${STAND_INS_DIR}/runtime-env.ts) but no readable ${STAND_INS_DIR}/migration.json, so it can't tell what the migration wrote or whether it was finalized. Restore the marker from git (git checkout -- <app>/${STAND_INS_DIR}/migration.json) or from the run's output, then run again; or finish by hand: install to refresh the lockfile, format the changed files, and check a frozen install.`,
          );
        return {
          found,
          summary: found.length ? alreadyMigratedMessage(found, apps) : null,
        };
      },
    );
    // Written but not finalized (an install, the format step or a check failed): finish only that,
    // after checking the files it lists and the same preflight a first run makes.
    const unfinished = moved.found.filter((marker) => !marker.finalized);
    if (unfinished.length === 1 && params.finalize !== false) {
      const marker = unfinished[0]!;
      const files = await step(
        `Check the files the migration marker of ${marker.app} lists`,
        () => {
          const why = markerFilesWhy(marker);
          if (why) throw new Error(why);
          return { written: marker.written.length };
        },
      );
      const installer = await preflight({ dir: marker.app }, params);
      const finalize = await finalizeMigration(
        { app: marker.app, written: marker.written, created: marker.created, config: marker.config },
        params,
        installer,
      );
      const sorting = sortReport(finalize.sortedImports, marker.app);
      return { app: marker.app, finalizedOnly: true, checked: files, summary: `Finished finalizing ${marker.app === "." ? "the target" : marker.app}: the lockfile is refreshed, the written files are formatted and a frozen install passes.${sorting.summary}`, flagged: [...manifestFlags, ...sorting.flagged], finalize };
    }
    if (moved.summary)
      return {
        alreadyMigrated: moved.found.map((marker) => marker.app),
        summary: moved.summary,
        ...(manifestFlags.length ? { flagged: manifestFlags } : {}),
      };
  }

  // A step callback gets the values it captures as JSON, so "none" is null.
  const wanted: string | null =
    params.app ??
    (apps.length > 1
      ? await step(
          "Ask which Next.js app to move to TanStack Start",
          choose(
            "Which Next.js app should move to TanStack Start? (--param app=<dir> picks it without asking)",
            apps,
          ),
        )
      : null);
  const foundApp = await step("Find the app that uses Next.js's app router", () => {
    try { return next().appRouterApp(wanted ?? undefined); }
    catch (error) {
      if (!manifestFlags.length) throw error;
      throw new Error(`${error instanceof Error ? error.message : String(error)}. The engine omitted ${manifestFlags.map(flag => flag.file).join(", ")} from its package inventory. Make these manifests visible (check Git ignore rules and JSON syntax) and rerun.`);
    }
  });

  await step(
    "Check that the files TanStack Start writes are free in the app",
    () => {
      const { taken, why } = startFilesTaken(foundApp);
      if (why) throw new Error(why);
      return { taken };
    },
  );

  // Where the dependencies install and with what, checked before anything is installed or written.
  const installer = await preflight(foundApp, params);
  const beforeInstallFiles = await step(
    "List physical convention files before installing",
    shell({ cwd: foundApp.dir })`node -e ${LIST_PHYSICAL_CONVENTIONS} ${foundApp.dir}`,
  );
  const beforeInstall = await step("Check Next.js convention files before installing", () =>
    checkConventionSources(foundApp, beforeInstallFiles.stdout),
  );

  // What tests load is found by following imports; one that resolves to no installed package
  // makes it unknown, and every call site a test might reach keeps its stand-in.
  if (params.install !== false) {
    const label =
      "Install dependencies from the lockfile, so the modules tests import resolve";
    if (installer.lockfile) {
      await step(label, shell(installer.frozen));
      await step(
        "Check the first install left the package manager's config as it was",
        () => {
          const changed = configChanges(installer.config);
          if (changed.length && !params.acceptConfigChanges)
            throw new Error(
              `the install from the lockfile changed the package manager's config: ${changed.join(", ")}. Nothing of the migration was written. Review the change (git diff ${changed.join(" ")}), then revert it or run again with --param acceptConfigChanges=true`,
            );
          return { changed };
        },
      );
    } else
      await step(label, () => ({
        skipped: `no ${installer.manager} lockfile at the root, so nothing is installed first; what tests load may read as unknown`,
      }));
  }

  const afterInstallFiles = params.install !== false && installer.lockfile
    ? await step(
      "List physical convention files after installing",
      shell({ cwd: foundApp.dir })`node -e ${LIST_PHYSICAL_CONVENTIONS} ${foundApp.dir}`,
    ) : null;
  const app = afterInstallFiles
    ? await step("Re-check Next.js convention files after installing", () => {
      const nextjs = next();
      nextjs.forgetApps();
      const refreshed = nextjs.appRouterApp(foundApp.dir);
      const after = checkConventionSources(refreshed, afterInstallFiles.stdout);
      if (after.proxy !== beforeInstall.proxy || after.hook !== beforeInstall.hook || after.configFile !== beforeInstall.configFile)
        throw new Error("Installing dependencies changed which Next.js convention files would run, or which next.config applies. Nothing was written by the migration. Review the installed config and run again");
      return refreshed;
    }) : foundApp;

  const nextPeers = await step(
    "List packages that declare next as a peer dependency",
    dependencyGraph((graph) => {
      const peers = graph.dependents("next", {
        includeThirdParty: true,
        kinds: "peer",
      });
      return { names: [...new Set(peers.map((edge) => edge.from.name))], lockfiles: [...graph.lockfiles] };
    }),
  );

  const inventory = await step("Inventory the Next.js app: routes, config, fonts, assets", () => {
    const nextjs = next();
    const sources = nextjs.sourceFiles(app, { outside: writtenDirs(app) });
    const { modules, boundaryFlags } = nextjs.routeModuleInventory(app);
    const lockfileFlags = new Map(boundaryFlags.map(flag => [flag.file, flag]));
    for (const file of rootLockfiles()) {
      if (nextPeers.lockfiles.includes(file)) continue;
      const peerGap = "dependency graph did not read this lockfile: the installed Next.js version and packages declaring Next.js as a peer could not be fully checked";
      const why = lockfileFlags.get(file)?.why;
      lockfileFlags.set(file, { file, why: why ? `${why}; ${peerGap}` : peerGap });
    }
    return {
      sources,
      jsWithJsx: jsFilesWithJsx(sources),
      // next/web-vitals gets a stand-in on the web-vitals package, which the app then depends on.
      webVitals: sources.some((file) => /["']next\/web-vitals(?:\.js)?["']/.test(files.read(file))),
      routeFiles: nextjs.appRouterFiles(app),
      documentLayouts: nextjs.documentLayouts(app),
      routeModules: modules,
      lockfileFlags: [...lockfileFlags.values()],
      incompleteSafetyChecks: boundaryFlags.length,
      parallelSlots: nextjs.parallelSlots(app),
      metadataFiles: nextjs.metadataFiles(app),
      imageFiles: nextjs.imageFiles(app),
      fonts: nextjs.fonts(app, sources),
      ...readInstrumentationFile(app),
      ...readNextConfig(app),
      esModules: nextjs.usesEsModules(app),
      ...readProxyFile(app),
      ...readTailwind(app),
      assetReads: nextjs.tracedAssetReads(app),
      serverExternals: nextjs.serverExternalPackages(),
      serverFileAssetPackages: nextjs.serverFileAssetPackages(),
      packagesImportingNext: nextjs.packagesImportingNext(
        app,
        nextPeers.names,
      ),
      ownPackages: nextjs.ownPackages(),
      pagesApiRoutes: nextjs.pagesApiRoutes(app),
    };
  });

  const plan = await step("Map each app router file to a TanStack Router route file", () => {
    return planFileRoutes(inventory.routeFiles, {
      app: app.dir,
      documentLayouts: inventory.documentLayouts,
    });
  });

  const rootParams = await step("Check next/root-params imports and the root layout before writing", () =>
    planRootParams(inventory.sources, plan, inventory.routeFiles),
  );

  const pagesApi = await step(
    "Map each pages API route to a TanStack Start server route at the same URL",
    () => {
      return planPagesApiRoutes(app, inventory.pagesApiRoutes, {
        taken: takenRoutes(inventory.routeFiles, plan),
      });
    },
  );

  const routes = await step(
    "Rewrite each page, layout and route handler as a TanStack Router file route",
    () => {
      return fileRoutes(app, plan, inventory, pagesApi, rootParams);
    },
  );

  const tests = await step("Rewrite tests that mount Next.js's router contexts to render under TanStack Router", () => {
    return routerTests(app, inventory);
  });

  const testLoads = await step(
    "List the modules tests load, and which load them with next/navigation or next/link mocked",
    () => {
      return modulesTestsLoad(app, inventory);
    },
  );

  const inApp = app.dir === "." ? "**" : `${app.dir}/**`;
  const code = await step(
    "Rewrite links, navigation, notFound and redirect for TanStack Router where proven, repoint other next/* imports at the stand-ins, and turn server actions into server functions",
    () => {
      return appCode(app, plan, inventory, {
        except: [routes.rootLayout, routes.documentLayout, ...tests.routerTests],
        routerDiagnosticFiles: tests.flagged.map(({ file }) => file),
        testLoads,
      });
    },
  );

  const importedOutsideApp = await step(
    "Find modules outside the app that import next/link or next/navigation",
    forEachFile(
      {
        include: ["**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}"],
        exclude: [`${inApp}`, "**/node_modules/**"],
      },
      (file) => {
        const found = [LINK_MODULE, NAVIGATION_MODULE].filter((specifier) =>
          new RegExp(`["']${specifier}["']`).test(file.text),
        );
        return found.length ? found : undefined;
      },
    ),
  );
  const unusedStandIns = [LINK_MODULE, NAVIGATION_MODULE].filter(
    (specifier) =>
      !code.standInsKept.includes(specifier) &&
      !inventory.packagesImportingNext.length &&
      !importedOutsideApp.outputs.flat().includes(specifier) &&
      !tests.routerTests.length,
  );
  if (!rootParams) unusedStandIns.push(ROOT_PARAMS_MODULE);
  if (!inventory.webVitals) unusedStandIns.push("next/web-vitals");

  const standIns = await step(
    "Add stand-in modules for the next/* imports the app keeps",
    () => {
      return standInModules(app, inventory.fonts, {
        without: inventory.proxyFile ? unusedStandIns : [...unusedStandIns, "static-proxy", "static-proxy-dev", "static-proxy-path"],
        pagesApi: pagesApi.routes.length > 0,
        rootParams,
      });
    },
  );

  const tsconfig = await step("Read effective TypeScript path aliases, including extended configs", () => readAppTsconfig(app));
  const setup = await step(
    "Write vite.config, app.config, server.ts and router.tsx from next.config",
    () => {
      return buildSetup(app, code, inventory, unusedStandIns, inventory.routeFiles, routes.rscHandlers,
        tsconfig?.unresolved.length ? {} : tsconfig?.appPaths ?? {});
    },
  );
  if (setup.facts.staticExportLine !== undefined) {
    await step("Static export is not migrated: this run writes a Nitro server; configure Start prerendering before deploying", () => ({
      file: app.configFile,
      line: setup.facts.staticExportLine,
    }));
  }
  if (inventory.assetReads.runtimeFlags.length) {
    await step("Review runtime file and package reads before shipping .output", () => inventory.assetReads.runtimeFlags);
  }

  const typesAndTests = await step(
    "Alias next/* in TypeScript and test configs and replace supported Next Jest wrappers",
    () => {
      return typeAndTestSetup(
        app,
        inventory.packagesImportingNext,
        unusedStandIns,
        inventory.config,
        tsconfig,
      );
    },
  );

  const manifests = await step(
    "Plan package.json: Next.js's dependencies and scripts replaced with TanStack Start's",
    () => {
      return manifestPlan(
        app,
        { facts: { ...setup.facts, pagesApi: pagesApi.routes.length > 0 }, jest: typesAndTests.jest },
        inventory.ownPackages,
      );
    },
  );

  const dockerfileGlobs = [
    `${inApp}/Dockerfile*`,
    `${inApp}/*.Dockerfile`,
    "Dockerfile*",
    "*.Dockerfile",
  ];
  const deletedConfig = setup.changes.flatMap(change =>
    "op" in change && change.op === "delete" && /(?:^|\/)next\.config\.[^/]+$/.test(change.path) ? [change.path] : [],
  )[0] ?? null;
  const dockerfiles = await step(
    "Rewrite Dockerfiles to copy and start Nitro's .output instead of Next.js's standalone server",
    forEachFile({ include: dockerfileGlobs }, (file) => {
      const dockerfile = docker();
      const parsed = dockerfile.read(file.text);
      const image = next().dockerImage(file.path, parsed, app.dir);
      const nitro = tanstackReactStart().nitroServer(image?.servers ?? [], {
        workdirNote: RUNS_FROM_APP_DIR,
      });
      const rewritten = dockerfile.rewrite(file.path, parsed, nitro);
      const written = rewritten.changes.length ? [file.path] : [];
      return {
        // Replaced in the step that writes everything: see replaceWholeFile.
        changes: [] as CommitChange[],
        replaced: rewritten.changes.length
          ? [{ path: file.path, text: rewritten.text }]
          : [],
        written,
        flagged: [
          ...(image ? next().leftInImage(image, rewritten) : []),
          ...dockerLeftovers(file.path, parsed, rewritten, deletedConfig, image?.standalone === true),
        ],
      };
    }),
  );

  const pieces = [
    routes,
    standIns,
    tests,
    code,
    setup,
    typesAndTests,
    ...dockerfiles.outputs,
  ];
  const otherWrites = pieces.filter((piece) => piece !== code).flatMap(({ written }) => written);

  // Independent of how the inventory chose them: no app that builds without a proxy or instrumentation file Next.js runs.
  const plannedChanges = pieces.flatMap((piece) => piece.changes);
  const physicalConventions = await step(
    "List physical request boundary and instrumentation files, including links",
    shell({ cwd: app.dir })`node -e ${LIST_PHYSICAL_CONVENTIONS} ${app.dir}`,
  );
  await step("Check the request boundary and instrumentation Next.js runs are both moved", () =>
    checkConventionFilesMoved(app, plannedChanges, physicalConventions.stdout));

  const editedManifests = await step("Write every planned change and update package.json's dependencies and scripts", () => {
    const contested = code.wholeFileWrites.find((file) => otherWrites.includes(file));
    if (contested)
      throw new Error(`${contested}: the action/instrumentation rewrite owns the whole file, but another migration step also planned to edit it; compose the edits before writing`);
    const manifestsEdited = applyManifestPlan(app, manifests);
    const written = [
      ...pieces.flatMap((piece) => piece.written),
      ...manifestsEdited,
    ];
    // What isn't there yet is created by this commit; the rest is changed (or deleted) in place.
    const created = written.filter((path) => !pathExists(path));
    commitChanges([
      ...plannedChanges,
      ...dockerfiles.outputs.flatMap((dockerfile) =>
        dockerfile.replaced.map(({ path, text }) =>
          replaceWholeFile(path, text),
        ),
      ),
      createFile(
        markerPath(app.dir),
        markerText({ app: app.dir, finalized: false, written, created, config: installer.config }),
      ),
    ]);
    return { manifestsEdited, created };
  });

  // The write step raises catalog entries in pnpm-workspace.yaml (dependencies().bump()), which is
  // also the package manager's config: the installs after it are checked against the config as the
  // migration left it, not as it was before the run. The first install was checked before the write.
  const configAfterWrite = await step(
    "Record the package manager's config as the migration left it",
    () => {
      const config = Object.fromEntries(
        PACKAGE_MANAGER_CONFIG.map((path) => [path, fingerprint(readIfThere(path))]),
      );
      const path = markerPath(app.dir);
      const text = files.read(path);
      const marker = JSON.parse(text);
      marker.config = config;
      commitChanges([
        parse({ text, path }).root().replace(`${JSON.stringify(marker, null, 2)}\n`),
      ]);
      return config;
    },
  );

  const testLoadsFlag = unknownTestLoads(testLoads, code.navigation, {
    ran: params.install !== false,
    skippedScripts: installer.skippedScripts,
  });
  const written = [
    ...pieces.flatMap((piece) => piece.written),
    ...editedManifests.manifestsEdited,
  ];
  const untouchedNextUrls = await step(
    "Flag Next asset URLs in untouched files",
    forEachFile({ include: `${inApp}/*`, exclude: ["**/node_modules/**", "**/.next/**", "**/.output/**", "**/.git/**"], containing: "/_next/" }, (file) => {
      if (written.includes(file.path)) return [];
      return file.text.split("\n").flatMap((line, i) => line.includes("/_next/") ? [{
        file: file.path, line: i + 1,
        why: "still refers to /_next/; review URLs and cache rules for Start's routes and built assets",
      }] : []);
    }),
  );
  const migrated = {
    summary: code.navigationJsxFallback.length
      ? `Native navigation analysis skipped (${code.navigationJsxFallback.map(({ file, line }) => `${file}:${line}`).join(", ")}); imports use the navigation stand-ins instead.`
      : navigationSummary(code.navigation),
    app: app.dir,
    routes: routes.routes,
    skipped: routes.skipped,
    dropped: setup.dropped,
    unknown: setup.unknown,
    inlinedFiles: setup.inlinedFiles,
    routerTests: tests.routerTests,
    navigation: code.navigation,
    dockerfiles: dockerfiles.outputs.flatMap(
      (dockerfile) => dockerfile.written,
    ),
    lifecycleScriptsSkipped: installer.skippedScripts,
    flagged: [
      ...(rootParams?.flagged ?? []),
      ...routes.flagged,
      ...manifestFlags,
      ...inventory.lockfileFlags,
      ...code.flagged,
      ...(app.inheritedConfigFile ? [{
        file: app.inheritedConfigFile,
        why: `${app.dir} inherited this shared Next.js config. It was left untouched. ${inventory.config
          ? "Supported settings were copied into the app's own app.config.ts."
          : "Its runtime options were not copied; review redirects, rewrites, headers, basePath and env for this app."}`,
      }] : []),
      ...(app.pageExtensionsUnknown
        ? [
            {
              file: app.pageExtensionsUnknown.file,
              line: app.pageExtensionsUnknown.line,
              why: `${app.pageExtensionsUnknown.why}: pageExtensions couldn't be read with certainty. The route inventory uses the inner literal list when available, otherwise Next.js's default extensions; check that every route was moved`,
            },
          ]
        : []),
      ...(app.pageExtensionsAssumed
        ? [
            {
              file: app.pageExtensionsAssumed.file,
              line: app.pageExtensionsAssumed.line,
              why: `${app.pageExtensionsAssumed.why}, so Next.js's default pageExtensions were assumed for convention files; the route inventory uses the inner literal list when available, otherwise defaults (the migration reads next.config before installing). A plugin that sets pageExtensions would hide a renamed middleware or proxy file (middleware.page.ts) and change which files are routes: install dependencies and run the migration again to check, or, where the package is a symlink (pnpm, file: dependencies), check the plugin by hand`,
            },
          ]
        : []),
      ...(inventory.proxyFlag ? [inventory.proxyFlag] : []),
      ...(inventory.instrumentationFlag ? [inventory.instrumentationFlag] : []),
      ...(inventory.tailwindFlag ? [inventory.tailwindFlag] : []),
      ...inventory.fonts.flagged,
      ...tests.flagged,
      ...manifests.flagged,
      ...testLoadsFlag,
      ...setup.flagged,
      ...typesAndTests.flagged,
      ...dockerfiles.outputs.flatMap((dockerfile) => dockerfile.flagged),
      ...untouchedNextUrls.outputs.flat(),
    ],
  };
  const finalize = params.finalize === false ? undefined : await finalizeMigration(
    { app: app.dir, written, created: editedManifests.created, config: configAfterWrite },
    params,
    installer,
  );
  const sorting = sortReport(finalize?.sortedImports, app.dir);
  migrated.flagged.push(...sorting.flagged);
  // The CLI prints the output's first hundred characters or so: the headline goes first.
  migrated.summary = `${migrationHeadline(migrated, testLoadsFlag[0]?.why, inventory.incompleteSafetyChecks)}\n\n${migrated.summary}${sorting.summary}`;
  return finalize ? { ...migrated, finalize } : migrated;
}

function sortReport(sort: ReturnType<typeof importSortOutcome> | null | undefined, app: string) {
  const flagged: Flag[] = sort?.skipped
    ? [{ file: inApp({ dir: app }, "package.json"), why: `Import sorting skipped: ${sort.skipped}` }]
    : [];
  return {
    flagged,
    summary: flagged.length ? `\n\n${flagged[0]!.why}` : sort?.files.length
      ? `\n\nSorted imports in ${sort.files.length} migrated files:\n${sort.files.map((file) => `  ${file}`).join("\n")}`
      : "",
  };
}

/**
 * After the write: refresh the lockfile, format what was written, check a frozen install, and
 * record in the migration marker that it's done. A failure says what is written already and how
 * to finish (run the migration again: it only finalizes) or undo it.
 */
async function finalizeMigration(
  migration: {
    app: string;
    written: readonly string[];
    created: readonly string[];
    /** The package manager's config as the migration's write step left it (the first install was checked before it). */
    config: Record<string, string | null>;
  },
  params: Params,
  installer: FromStep<ReturnType<typeof installCommands>>,
) {
  const appDir = migration.app;
  const written = migration.written;
  const label = appDir === "." ? "the target" : appDir;
  // Config changes are measured from the config as the write step left it (its catalog raises included),
  // recorded in the marker, so a retry can't take a changed config as its starting point.
  let at = "";
  try {
    at = "Check the package manager's config is as the migration left it";
    await step(at, () =>
      checkConfig(migration.config, "an earlier install", params.acceptConfigChanges === true),
    );
    at = "Install dependencies to refresh the lockfile";
    const lockfile = await step(at, shell(installer.refresh));
    at = "Check the install left the package manager's config as it was";
    await step(at, () =>
      checkConfig(migration.config, "the install", params.acceptConfigChanges === true),
    );
    at = "Check for the repository's ESLint import sorter";
    const sorterDir = params.sortImports === false ? null : await step(at, () => [appDir, "."].find((dir) => {
      const manifest = JSON.parse(readIfThere(`${dir === "." ? "" : `${dir}/`}package.json`) ?? "{}");
      const has = (name: string) => Boolean(manifest.devDependencies?.[name] ?? manifest.dependencies?.[name]);
      return has("eslint") && has("eslint-plugin-simple-import-sort");
    }) ?? null);
    const imports = written.filter((path) => /\.[cm]?[jt]sx?$/.test(path));
    const sort = sorterDir && imports.length
      ? await step("Apply only the existing import-sort rule to files the migration wrote", shell`node -e ${SORT_WRITTEN_IMPORTS} -- ${sorterDir} ${imports}`)
      : null;
    const sortedImports = sort ? importSortOutcome(sort.stdout ?? "") : null;
    at = "Find the formatter the repository sets up at its root";
    const formatter = await step(at, () => rootFormatter());
    const toFormat = formatter.bin
      ? [...written, markerPath(appDir)].filter(
          (path) =>
            FORMATTED_FILE.test(path) ||
            (path.endsWith(".css") && FORMATS_CSS.has(formatter.name!)),
        )
      : [];
    at = "Format the files the migration wrote";
    const formatted =
      formatter.bin && toFormat.length
        ? await step(
            at,
            shell`${formatter.bin} ${[...formatter.args]} ${toFormat}`,
          )
        : await step(at, () => ({
            formatter: formatter.name,
            formatted: false,
            why: formatter.why ?? "the migration wrote no file the formatter reads",
          }));
    at = "Check the refreshed lockfile passes a frozen install";
    const frozenInstall = await step(at, shell(installer.frozen));
    at = "Check the frozen install left the package manager's config as it was";
    await step(at, () =>
      checkConfig(migration.config, "the frozen install", params.acceptConfigChanges === true),
    );
    at = "Record in the migration marker that the migration is finalized";
    await step(at, () => {
      // Only the value changes, so the marker keeps the formatter's layout.
      const path = markerPath(appDir);
      const text = files.read(path);
      const flipped = text.replace(/("finalized"\s*:\s*)false/, "$1true");
      if (flipped === text) throw new Error(`${path} has no "finalized": false to mark`);
      commitChanges([parse({ text, path }).root().replace(flipped)]);
      return { marker: path };
    });
    return { lockfile, sortedImports, formatted, frozenInstall };
  } catch (error) {
    const why = String((error as Error)?.message ?? error).replace(
      /^(?:\w*Error: )*step '.*?' failed: /,
      "",
    );
    const changed = written.filter((path) => !migration.created.includes(path));
    const list = (paths: readonly string[]) =>
      paths.length <= 6 ? paths.join(" ") : `${paths.slice(0, 6).join(" ")} ... (${paths.length}, all in the marker)`;
    throw new Error(
      `The migration of ${label} is written (${written.length} files, listed in ${markerPath(appDir)}), but finalizing it stopped at "${at}": ${why}\n` +
        `To finish: fix that, then run the migration again on this tree with --allow-dirty (the tree now holds the migration's changes, and the CLI won't run on a dirty tree without it), or resume this run with the command the CLI prints below. It reads the marker and only finalizes: refreshes the lockfile, formats, checks a frozen install${params.acceptConfigChanges ? "" : " (add --param acceptConfigChanges=true to keep a config change it reports)"}.\n` +
        `To undo only the migration: git checkout -- ${list(changed)}${installer.lockfile ? ` ${installer.lockfile}` : ""}, and delete the files it created: ${list(migration.created)}. The marker lists both ("changed" and "created"); other changes in the tree are left alone.`,
    );
  }
}

/** Fails when the package manager's config differs from `before`, unless the change is accepted. */
function checkConfig(
  before: FromStep<Record<string, string | null>>,
  what: string,
  accept: boolean,
): { changed: string[] } {
  const changed = configChanges(before);
  if (changed.length && !accept)
    throw new Error(
      `${what} changed the package manager's config: ${changed.join(", ")}. Review the change (git diff ${changed.join(" ")}); keep it with --param acceptConfigChanges=true, or revert it (git checkout -- ${changed.join(" ")})`,
    );
  return { changed };
}

/**
 * The checks a run makes before it installs anything: the target isn't a package of a workspace
 * rooted outside it, and the package manager on the PATH is the version package.json pins.
 */
async function preflight(app: Pick<NextApp, "dir">, params: Params) {
  const installer = await step(
    "Check where the dependencies install, and with which package manager",
    () => {
      const why = workspaceChildWhy(app);
      if (why) throw new Error(why);
      return installCommands(params.lifecycleScripts === true, app);
    },
  );
  if (installer.declaredVersion && (params.install !== false || params.finalize !== false)) {
    const running = await step(
      `Check the package manager is the version package.json declares (${installer.manager}@${installer.declaredVersion})`,
      shell(`${installer.manager} --version`),
    );
    await step("Compare the package manager's version", () => {
      const why = managerVersionWhy(installer, running);
      if (why) throw new Error(why);
      return { version: installer.declaredVersion };
    });
  }
  return installer;
}

/**
 * One edit that replaces a whole file without a grammar of its own (a Dockerfile). The docker
 * model's `rewrite()` gives `deleteFile` + `createFile` of the path, which `createFile`'s docs
 * allow in one commit but CLI 2.2.1 refuses ("is created and also created, moved or deleted in
 * the same commit"). Obtain an edit with the original file's provenance, then extend it to
 * the full byte range; a fallback grammar need not cover every line or the final newline.
 */
function replaceWholeFile(path: string, next: string): Edit {
  const text = files.read(path);
  const root = parse({ text, path, language: "yaml" }).root();
  const edit = root.replace(next);
  edit.startPos = 0;
  edit.endPos = utf8Length(text);
  return edit;
}

/** The length of `text` in UTF-8 bytes, which edit positions count. */
function utf8Length(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/** Config files an install may change (pnpm adds to minimumReleaseAgeExclude in pnpm-workspace.yaml). */
const PACKAGE_MANAGER_CONFIG = [
  "pnpm-workspace.yaml",
  ".npmrc",
  ".yarnrc",
  ".yarnrc.yml",
  "bunfig.toml",
];

const readIfThere = (path: string): string | null => {
  try {
    return files.exists(path) ? files.read(path) : null;
  } catch {
    return null;
  }
};

/**
 * The repository's package manager (from `dependencies().packageManager`: the packageManager
 * field, the lockfile, pnpm-workspace.yaml) and its install commands at the root: `frozen`
 * installs what the lockfile says and fails when it doesn't match package.json, `refresh`
 * updates the lockfile. `config` is the text of its config files now, for `configChanges`.
 * (The engine branch the workflow was first written on had `dependencies().install()`; the
 * published CLI 2.2 doesn't, so the steps run these through `shell`.)
 */
function installCommands(
  lifecycleScripts: boolean,
  app: Pick<NextApp, "dir">,
): {
  manager: string;
  /** The version the `packageManager` field pins, or null. */
  declaredVersion: string | null;
  lockfile: string | null;
  frozen: string;
  refresh: string;
  config: Record<string, string | null>;
  /** Lifecycle scripts of the root's and the app's package.json the installs don't run, as `<package.json>: <name>`. */
  skippedScripts: string[];
} {
  const pm = dependencies().packageManager;
  const manager = pm?.name ?? "npm";
  const root = readIfThere("package.json");
  const field = root ? (JSON.parse(root).packageManager as string | undefined) : undefined;
  const declared = field?.startsWith(`${manager}@`)
    ? field.slice(manager.length + 1).split("+")[0]!
    : null;
  const major = Number((declared ?? pm?.version ?? "").split(".")[0]);
  // Yarn 2+ (Berry): pinned so, configured with .yarnrc.yml, or its lockfile (YAML with __metadata;
  // Yarn 1's has none). An unpinned Berry repo took Yarn 1's flags, and Yarn 4 rejects --ignore-scripts.
  const berry =
    manager === "yarn" &&
    (major >= 2 ||
      readIfThere(".yarnrc.yml") !== null ||
      /^__metadata:/m.test(readIfThere("yarn.lock") ?? ""));
  const [frozen, refresh] = {
    npm: ["npm ci", "npm install"],
    pnpm: [
      "pnpm install --frozen-lockfile",
      "pnpm install --no-frozen-lockfile",
    ],
    yarn: berry
      ? ["yarn install --immutable", "yarn install --no-immutable"]
      : ["yarn install --frozen-lockfile", "yarn install"],
    bun: ["bun install --frozen-lockfile", "bun install"],
  }[manager]!;
  // Lifecycle scripts can write files or need a database: off unless asked for.
  const ignore = lifecycleScripts ? "" : berry ? " --mode=skip-build" : " --ignore-scripts";
  // An install runs these for the root and for every package of the workspace.
  const manifests = [
    "package.json",
    inApp(app, "package.json"),
    ...dependencies()
      .packages({ all: true })
      .map((pkg) => (pkg.dir === "." ? "package.json" : `${pkg.dir}/package.json`)),
  ];
  const skippedScripts = lifecycleScripts
    ? []
    : [...new Set(manifests)].flatMap((path) => {
        const text = readIfThere(path);
        const scripts = text ? (JSON.parse(text).scripts ?? {}) : {};
        return LIFECYCLE_SCRIPTS.filter((name) => typeof scripts[name] === "string").map(
          (name) => `${path}: ${name} (${scripts[name]})`,
        );
      });
  return {
    manager,
    declaredVersion: declared,
    lockfile: pm?.lockfile ?? null,
    frozen: `${frozen!}${ignore}`,
    refresh: `${refresh!}${ignore}`,
    config: Object.fromEntries(
      PACKAGE_MANAGER_CONFIG.map((path) => [path, fingerprint(readIfThere(path))]),
    ),
    skippedScripts,
  };
}

/** The scripts an install runs on its own (npm also runs prepublish, and prepare's pre and post). */
const LIFECYCLE_SCRIPTS = [
  "preinstall",
  "install",
  "postinstall",
  "prepublish",
  "preprepare",
  "prepare",
  "postprepare",
];

/**
 * Why the package manager that would run isn't the one package.json pins (`packageManager:
 * "npm@10.0.0"` while npm 11 is on the PATH), or null when it is or can't be told (a dry run).
 */
function managerVersionWhy(
  installer: FromStep<{ manager: string; declaredVersion: string | null }>,
  running: unknown,
): string | null {
  const stdout = (running as { stdout?: string } | null)?.stdout;
  if (!installer.declaredVersion || typeof stdout !== "string") return null;
  const version = stdout.trim().split(/\s+/).at(-1)!.replace(/^v/, "");
  if (version === installer.declaredVersion) return null;
  return `package.json declares ${installer.manager}@${installer.declaredVersion}, but ${installer.manager} ${version} is the one on the PATH. Nothing was installed or written. Enable Corepack (corepack enable) or install ${installer.manager}@${installer.declaredVersion}, then run again; or run with --param install=false --param finalize=false and install yourself`;
}

/**
 * Why the target is a package inside a workspace whose root is outside it (its package.json uses
 * catalog: or workspace: ranges, and no workspace is declared at the target's root), or null.
 * The workflow sees only its target: installing there would pick the wrong package manager and
 * fail on those ranges, after writing the migration.
 */
function workspaceChildWhy(app: Pick<NextApp, "dir">): string | null {
  const root = readIfThere("package.json");
  if (!root) return null;
  const json = JSON.parse(root);
  if (json.workspaces || readIfThere("pnpm-workspace.yaml") !== null) return null;
  const refs = [inApp(app, "package.json"), "package.json"].flatMap((path) => {
    const text = readIfThere(path);
    if (!text) return [];
    const pkg = JSON.parse(text);
    return ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"].flatMap(
      (section) =>
        Object.entries((pkg[section] ?? {}) as Record<string, string>)
          .filter(([, range]) => /^(catalog|workspace):/.test(String(range)))
          .map(([name, range]) => `${name}@${range}`),
    );
  });
  if (!refs.length) return null;
  return `this target is a package of a workspace whose root is outside it (${[...new Set(refs)].slice(0, 3).join(", ")}${refs.length > 3 ? ", ..." : ""} need the workspace's catalog and packages), so the dependencies can't be resolved or installed from here. Nothing was installed or written. Run at the workspace root with --param app=<this package's directory>`;
}

/** The file the migration writes beside the stand-ins: what it wrote, and whether it was finalized. */
function markerPath(appDir: string): string {
  return appDir === "." || appDir === "" ? `${STAND_INS_DIR}/migration.json` : `${appDir}/${STAND_INS_DIR}/migration.json`;
}

const MIGRATED_BY = "@codemod-models/next-16-to-tanstack-start-1";
/** Bumped when the marker's shape changes; a retry refuses a marker of another version. */
const MARKER_VERSION = 2;

/**
 * The migration marker, committed with the migration: which app (its directory from the target
 * root the run was given), whether finalizing finished, the files it changed or deleted and the
 * ones it created, and fingerprints of the package manager's config before the run's first
 * install. A retry checks all of it before it installs or formats anything.
 */
function markerText(marker: {
  app: string;
  finalized: boolean;
  written: readonly string[];
  created: readonly string[];
  config: Record<string, string | null>;
}): string {
  const created = new Set(marker.created);
  return `${JSON.stringify(
    {
      migratedBy: MIGRATED_BY,
      markerVersion: MARKER_VERSION,
      app: marker.app,
      finalized: marker.finalized,
      changed: [...marker.written].filter((path) => !created.has(path)).sort(),
      created: [...created].sort(),
      config: marker.config,
    },
    null,
    2,
  )}\n`;
}

interface Marker {
  /** The directory the marker was found in. */
  dir: string;
  /** The app it records (its directory from the target root the migration ran at). */
  app: string;
  finalized: boolean;
  written: string[];
  created: string[];
  config: Record<string, string | null>;
  /** Why it can't be used, and how to repair it; null when it can. */
  problem: string | null;
}

/** Reads the marker at `dir`, checking its shape and that it belongs to this target root. */
function readMarker(dir: string, text: string): Marker | null {
  const path = markerPath(dir);
  const base: Marker = { dir, app: dir, finalized: false, written: [], created: [], config: {}, problem: null };
  const broken = (why: string): Marker => ({
    ...base,
    problem: `${path}: ${why}. The run stopped before installing or formatting anything. Restore it from git (git checkout -- ${path}) and run again; or, if the migration's files are as it left them, finish by hand: install to refresh the lockfile, format the changed files, and check a frozen install.`,
  });
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return broken(`isn't valid JSON (${(error as Error).message})`);
  }
  if (!json || typeof json !== "object" || json.migratedBy !== MIGRATED_BY) return null;
  if (json.markerVersion !== MARKER_VERSION)
    return json.finalized === true
      ? { ...base, finalized: true }
      : broken(`written by ${json.markerVersion === undefined ? "an older" : `another (${String(json.markerVersion)})`} version of this workflow, which recorded less than this one checks`);
  const strings = (value: unknown) => Array.isArray(value) && value.every((v) => typeof v === "string");
  if (!strings(json.changed) || !strings(json.created))
    return broken(`"changed" and "created" must be lists of paths`);
  const written = [...(json.changed as string[]), ...(json.created as string[])];
  if (!written.length) return broken("it lists no files");
  const config = json.config;
  if (!config || typeof config !== "object" || Object.values(config).some((v) => v !== null && typeof v !== "string"))
    return broken(`"config" must map each config file to its fingerprint or null`);
  if (typeof json.finalized !== "boolean") return broken(`"finalized" must be true or false`);
  if (json.app !== dir)
    return {
      ...base,
      app: String(json.app),
      problem: `${path} records a migration run with the target at a different root (app ${JSON.stringify(json.app)}, where this run finds it at ${JSON.stringify(dir)}). Run again with -t at that root${typeof json.app === "string" && json.app !== "." ? ` and --param app=${json.app}` : ""}, so the installs and the lockfile are the ones the migration used.`,
    };
  return {
    ...base,
    finalized: json.finalized as boolean,
    written,
    created: json.created as string[],
    config: config as Record<string, string | null>,
  };
}

/**
 * Why a marker's file list can't be finalized, or null: every path is relative, inside the app or
 * one of the root files the migration edits, and (unless the migration deleted it) still there.
 */
function markerFilesWhy(marker: FromStep<Marker>): string | null {
  const inside = (path: string) =>
    !path.startsWith("/") &&
    !path.split("/").includes("..") &&
    (marker.app === "." || path.startsWith(`${marker.app}/`) || ROOT_FILES_THE_MIGRATION_EDITS.test(path));
  const outside = marker.written.filter((path) => !inside(path));
  if (outside.length)
    return `${markerPath(marker.app)} lists files outside ${marker.app === "." ? "the target" : marker.app} that the migration doesn't write (${outside.slice(0, 3).join(", ")}). Nothing was installed or formatted. Restore the marker from git (git checkout -- ${markerPath(marker.app)}) and run again.`;
  const gone = marker.created.filter((path) => !pathExists(path));
  if (gone.length)
    return `files the migration created are gone (${gone.slice(0, 3).join(", ")}${gone.length > 3 ? `, and ${gone.length - 3} more` : ""}), so the tree isn't the migration's any more. Nothing was installed or formatted. Restore them (git stash pop, or undo the revert), or start again from the Next.js app.`;
  return null;
}

/** The files outside the app the migration may write: the root's manifests, Turborepo's config, Dockerfiles. */
const ROOT_FILES_THE_MIGRATION_EDITS =
  /^(?:package\.json|pnpm-workspace\.yaml|turbo\.jsonc?|(?:[^/]+\.)?Dockerfile(?:\.[^/]+)?|[^/]+\.Dockerfile)$/;

/** Packages that hold the stand-ins this workflow writes but no marker: a marker deleted or lost. */
function orphanedMigrations(): string[] {
  return dependencies()
    .packages({ all: true })
    .map((pkg) => pkg.dir)
    .filter(
      (dir) =>
        readIfThere(markerPath(dir)) === null &&
        readIfThere(dir === "." ? `${STAND_INS_DIR}/runtime-env.ts` : `${dir}/${STAND_INS_DIR}/runtime-env.ts`) !== null,
    )
    .sort();
}

/** The package manager's config files whose text differs from `before` (fingerprints). */
function configChanges(before: FromStep<Record<string, string | null>>): string[] {
  return Object.entries(before)
    .filter(([path, print]) => fingerprint(readIfThere(path)) !== print)
    .map(([path]) => path);
}

/**
 * A short fingerprint of a file's text (FNV-1a, with its length), or null for no file: enough to
 * tell a change, and safe to keep in the marker where the text (an .npmrc's token) wouldn't be.
 */
function fingerprint(text: string | null): string | null {
  if (text === null) return null;
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${text.length}:${hash.toString(16)}`;
}

/** Whether a path is there; a symlink counts (files.exists refuses to follow one, and throws). */
function pathExists(path: string): boolean {
  try {
    return files.exists(path);
  } catch {
    return true;
  }
}

/** The files the format step gives the formatter: code and JSON (and CSS, to the formatters in FORMATS_CSS), not Dockerfiles. */
const FORMATTED_FILE = /\.(m|c)?[jt]sx?$|\.json$/;
/** Formatters that format CSS out of the box, so the written CSS (fonts.css) passes their check too. Biome's CSS formatter is opt-in. */
const FORMATS_CSS = new Set(["oxfmt", "prettier"]);

/** The formatters the format step knows: what the root declares, its config files, and how to run it on files. */
const FORMATTERS = [
  {
    name: "oxfmt",
    configs: [".oxfmtrc.json", ".oxfmtrc.jsonc"],
    args: [] as string[],
  },
  {
    name: "prettier",
    configs: [
      ".prettierrc",
      ".prettierrc.json",
      ".prettierrc.yaml",
      ".prettierrc.yml",
      ".prettierrc.js",
      ".prettierrc.cjs",
      ".prettierrc.mjs",
      "prettier.config.js",
      "prettier.config.cjs",
      "prettier.config.mjs",
      "prettier.config.ts",
    ],
    args: ["--write"],
  },
  {
    name: "biome",
    pkg: "@biomejs/biome",
    configs: ["biome.json", "biome.jsonc"],
    args: ["format", "--write"],
  },
];

/**
 * The formatter the repository sets up: declared in the root package.json, configured at the root
 * and installed. None, or more than one, and nothing is formatted, with why. (The CLI's
 * `languageServer().format()` did this on the engine branch the workflow was first written on; the
 * published 2.2 has no `languageServer`, so the step runs the formatter's own bin.)
 */
function rootFormatter(): {
  name: string | null;
  bin: string | null;
  args: string[];
  why?: string;
} {
  const exists = (path: string) => {
    try {
      return files.exists(path);
    } catch {
      return false;
    }
  };
  const root = exists("package.json") ? JSON.parse(files.read("package.json")) : {};
  const declared = (name: string) =>
    Boolean(root.devDependencies?.[name] ?? root.dependencies?.[name]);
  const set = FORMATTERS.filter(
    (f) =>
      declared(f.pkg ?? f.name) &&
      (f.configs.some(exists) || (f.name === "prettier" && root.prettier)),
  );
  if (set.length !== 1)
    return {
      name: null,
      bin: null,
      args: [],
      why: set.length
        ? `the root sets up ${set.map((f) => f.name).join(" and ")}; format the written files with the one you use`
        : "the root package.json declares no oxfmt, prettier or biome with its config at the root",
    };
  const [formatter] = set;
  const bin = `node_modules/.bin/${formatter!.name}`;
  // npm, pnpm, yarn and bun install bins as symlinks, which `files.exists` refuses to follow
  // ("symlinks are not followed"): a link there counts as installed, and the shell runs it.
  const installed = (() => {
    try {
      return files.exists(bin);
    } catch (error) {
      return /symlinks are not followed/.test(String(error));
    }
  })();
  if (!installed)
    return {
      name: formatter!.name,
      bin: null,
      args: [],
      why: `${formatter!.name} is set up but ${bin} isn't installed`,
    };
  return { name: formatter!.name, bin: `./${bin}`, args: formatter!.args };
}

/** Check the dependency inventory against physical manifests, without widening source scans. */
function inventoryAppManifests(wanted: string | null): { apps: string[]; manifestFlags: Flag[] } {
  const visible = new Set(dependencies().packages({ all: true }).map(pkg => pkg.manifest));
  // The 2.2.1 engine already includes ignored files in files.list; 2.3.0 needs the option.
  const physical = (files.list as (glob: string, options: { includeIgnored: true }) => string[])(
    "**/package.json", { includeIgnored: true },
  );
  const manifestFlags = physical
    .filter(file => !visible.has(file) && !/(?:^|\/)(?:node_modules|\.git|\.next|\.output)\//.test(file))
    .map(file => ({
      file,
      why: "dependency inventory omitted this package.json (check Git ignore rules and JSON syntax); app discovery, workspace packages, versions and install-script checks may be incomplete",
    }));
  const wantedFile = wanted ? inApp({ dir: wanted }, "package.json") : null;
  const required = manifestFlags.find(flag => flag.file === "package.json" || flag.file === wantedFile);
  if (required)
    throw new Error(`${required.file}: ${required.why}. Make the manifest visible and rerun; nothing was installed or written.`);
  return { apps: next().appRouterApps(), manifestFlags };
}

/**
 * The packages this workflow already moved: package.json declares TanStack Start and not `next`,
 * and the root route it writes is there. Sorted by directory.
 */
function migrationMarkers(): Marker[] {
  const found: Marker[] = [];
  for (const pkg of dependencies().packages({ all: true })) {
    const text = readIfThere(markerPath(pkg.dir));
    if (text === null) continue;
    const marker = readMarker(pkg.dir, text);
    if (marker) found.push(marker);
  }
  return found.sort((a, b) => a.dir.localeCompare(b.dir));
}

/**
 * The summary's first paragraph: what moved and what needs a look, counted, and where the details
 * are. The CLI prints only the start of the output, so the counts come first.
 */
function migrationHeadline(
  out: {
    app: string;
    routes: number;
    skipped: readonly unknown[];
    flagged: readonly unknown[];
    lifecycleScriptsSkipped: readonly string[];
    unknown: readonly string[];
  },
  testLoads: string | undefined,
  incompleteSafetyChecks: number,
): string {
  const inlineActions = out.flagged.filter((flag) =>
    String((flag as { why?: string }).why ?? "").startsWith("inline server action"),
  ).length;
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const parts = [
    incompleteSafetyChecks ? `${plural(incompleteSafetyChecks, "safety check")} couldn't complete` : "",
    `${plural(out.flagged.length, "flag")} to review`,
    out.skipped.length ? `${plural(out.skipped.length, "route")} skipped` : "",
    out.lifecycleScriptsSkipped.length
      ? `${plural(out.lifecycleScriptsSkipped.length, "install script")} not run`
      : "",
    out.unknown.length
      ? `${plural(out.unknown.length, "next.config option")} not understood (${out.unknown.join(", ")})`
      : "",
  ].filter(Boolean);
  const where = `${out.app === "." ? "the target" : out.app}`;
  return [
    `Moved ${where} to TanStack Start (${plural(out.routes, "route")}): ${parts.join(", ")}.`,
    `The whole output (flagged, skipped, lifecycleScriptsSkipped, unknown) is in \`codemod workflow status --id <run id> --format json\` (the id is printed below).`,
    ...(out.lifecycleScriptsSkipped.length
      ? [
          "Install scripts didn't run (lifecycleScriptsSkipped lists them): run their code generators, not database migrations, before you typecheck or test this app or any other package of the workspace, since generated code they import may be missing.",
        ]
      : []),
    ...(inlineActions
      ? [
          `${plural(inlineActions, "inline server action")} (a "use server" function inside a component) won't run: move ${inlineActions === 1 ? "it" : "each"} to a "use server" module; flagged with ${inlineActions === 1 ? "its" : "each"} file and line.`,
        ]
      : []),
    ...(testLoads ? [`Native navigation: ${testLoads}.`] : []),
  ].join("\n");
}

function alreadyMigratedMessage(
  markers: readonly { app: string; finalized: boolean }[],
  otherApps: readonly string[] = [],
): string {
  const list = markers
    .map((m) => `${m.app === "." ? "the target" : m.app}${m.finalized ? "" : " (written, not finalized)"}`)
    .join(", ");
  const others = otherApps.length
    ? `${otherApps.join(", ")} ${otherApps.length === 1 ? "is a different Next.js app" : "are different Next.js apps"}: pass --param app=${otherApps[0]} to migrate ${otherApps.length === 1 ? "it" : "one"}.`
    : "No Next.js 16 app router app is left to move.";
  return `Nothing to do: this workflow already moved ${list} to TanStack Start (${markerPath(".")} in the app records it). ${others} To migrate ${markers.length === 1 ? "it" : "them"} again, restore the Next.js app first (git checkout or git stash the migration's changes) and rerun.`;
}

/** What the migration writes under the app's src/: Start's entries, the route tree, the routes, the stand-ins. */
function startOwned(): string[] {
  return [
    "src/server.ts",
    "src/router.tsx",
    "src/routeTree.gen.ts",
    `${ROUTES_DIR}/`,
    `${STAND_INS_DIR}/`,
  ];
}

/**
 * The app's files at the paths the migration writes or TanStack Router reads as routes, and what
 * to do about them; the run stops there, before anything is written.
 */
function startFilesTaken(app: Pick<NextApp, "dir">): {
  taken: string[];
  why: string | null;
} {
  const taken: string[] = [];
  for (const owned of startOwned()) {
    const path = inApp(app, owned);
    if (owned.endsWith("/")) {
      // Ignored generated files can still collide. The 2.2 types don't declare this
      // option, but that engine already includes ignored files.
      taken.push(...(files.list as (glob: string, options: { includeIgnored: true }) => string[])(
        `${path}**/*`, { includeIgnored: true },
      ));
    } else if (files.exists(path)) taken.push(path);
  }
  taken.sort();
  return {
    taken,
    why: taken.length
      ? `${taken.join(", ")} already exist where TanStack Start keeps its server entry, router, route tree and routes (${startOwned().join(", ")}), and TanStack Router would read any file under ${ROUTES_DIR} as a route. Move them (and their imports), commit, and run the migration again; nothing was written.`
      : null,
  };
}

/**
 * The request boundary (proxy.ts, else middleware.ts), or why there isn't one to move: with both,
 * Next.js refuses to build, and which one was meant is the author's call, so neither runs and the
 * run says so.
 */
function readProxyFile(app: NextApp): {
  proxyFile: string | null;
  proxyFlag: Flag | null;
} {
  const { file, flag } = conventionFileToMove(app, next().proxyFile(app), REQUEST_BOUNDARIES, "request boundary", "a proxy Next.js might not have run only fails closed, while leaving one out would serve every route ungated");
  return { proxyFile: file, proxyFlag: flag };
}

/** instrumentation.ts as the model found it, by the same rule as the request boundary (conventionFileToMove). */
function readInstrumentationFile(app: NextApp): {
  instrumentationFile: string | null;
  instrumentationFlag: Flag | null;
} {
  const { file, flag } = conventionFileToMove(app, next().instrumentationFile(app), INSTRUMENTATION, "instrumentation file", "leaving it out would skip register() (often what sets up auth, tracing or the database) without a sign");
  return { instrumentationFile: file, instrumentationFlag: flag };
}

/** Next.js's default pageExtensions: what it looks for when next.config doesn't set them. */
const DEFAULT_CONVENTION_EXTENSIONS = ["tsx", "ts", "jsx", "js"] as const;
const REQUEST_BOUNDARIES = ["proxy", "middleware"] as const;
const INSTRUMENTATION = ["instrumentation"] as const;

// files.list omits symlinks, but Next checks them as files. Do not open their targets; a
// plausible link that the engine cannot inventory must stop the migration, not disappear.
const LIST_PHYSICAL_CONVENTIONS = `
const fs = require("node:fs");
const path = require("node:path");
const found = [];
for (const dir of [".", "src"]) {
  const info = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (!info) continue;
  if (info.isSymbolicLink()) throw new Error("Cannot inspect convention files in linked " + dir + "/. Nothing was written");
  if (!info.isDirectory()) continue;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if ((entry.isFile() || entry.isSymbolicLink()) && /^(?:proxy|middleware|instrumentation)[.]/.test(entry.name))
      found.push((dir === "." ? "" : "src/") + entry.name);
  }
}
// Next searches to the filesystem root, not the workspace or .git root. Do not open
// external configs or follow a config symlink out of the codemod's readable target.
const appDir = process.argv[1];
const root = path.resolve(process.cwd(), ...appDir.split("/").filter(x => x && x !== ".").map(() => ".."));
function findConfig(names) {
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    for (const name of names) {
      const file = path.join(dir, name);
      if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) continue;
      const relative = path.relative(root, file);
      return {
        file: relative.split(path.sep).join("/"),
        outside: relative.startsWith(".." + path.sep) || path.isAbsolute(relative),
        link: fs.lstatSync(file).isSymbolicLink(),
      };
    }
    if (dir === path.dirname(dir)) return null;
  }
}
const config = findConfig(${JSON.stringify(CONFIG_NAMES)}) ?? findConfig(${JSON.stringify(UNSUPPORTED_CONFIG_NAMES)});
console.log(JSON.stringify({ conventions: found.sort(), config }));
`;

/** List by stem, not by language or by the inventory's provisional extensions. Include ignored files. */
function conventionCandidates(app: Pick<NextApp, "dir">, names: readonly string[]): string[] {
  const list = files.list as (glob: string, options: { includeIgnored: true }) => string[];
  return ["", "src/"].flatMap(dir => {
    const prefix = inApp(app, dir);
    return names.flatMap(name => list(`${prefix}${name}.*`, { includeIgnored: true }))
      .filter(path => !path.slice(prefix.length).includes("/"));
  }).sort();
}

/** Next's build uses the directory beside pages/ when present, else the one beside app/. */
function conventionPrefix(app: Pick<NextApp, "dir">): string {
  const router = ["pages", "src/pages", "app", "src/app"].find(dir => files.exists(inApp(app, dir)));
  return inApp(app, router?.startsWith("src/") ? "src/" : "");
}

function matchesConvention(app: Pick<NextApp, "dir">, path: string, names: readonly string[], extensions: readonly string[]): boolean {
  const prefix = conventionPrefix(app);
  return names.some(name => extensions.some(ext => path === `${prefix}${name}.${ext}`));
}

function conventionFileToMove(
  app: NextApp,
  found: ReturnType<ReturnType<typeof next>["proxyFile"]>,
  names: readonly string[],
  what: string,
  failOpen: string,
): { file: string | null; flag: Flag | null } {
  const uncertain = app.pageExtensionsUnknown ?? app.pageExtensionsAssumed ?? null;
  if (!uncertain) {
    if (found === null || typeof found === "string") return { file: found, flag: null };
    throw new Error(`${found.candidates.join(", ")}: ${found.why}. Nothing was written: Next.js runs one ${what}, and the migration won't pick one (${failOpen}). Keep the one Next.js runs, delete the other, and run the migration again`);
  }
  const candidates = conventionCandidates(app, names);
  const eligible = candidates.filter(path => matchesConvention(app, path, names, DEFAULT_CONVENTION_EXTENSIONS));
  if (!candidates.length) return { file: null, flag: null };
  if (candidates.length !== 1 || eligible.length !== 1)
    throw new Error(otherEndingStop(candidates, what, uncertain.why, failOpen));

  const file = eligible[0]!;
  return {
    file: names === INSTRUMENTATION ? file : fromApp(app, file),
    flag: {
      file: uncertain.file,
      line: uncertain.line,
      why: `${uncertain.why}: ${file} is moved as the ${what} anyway, as if pageExtensions were Next.js's defaults (${failOpen}). Verify Next.js ran it and the migrated app should too`,
    },
  };
}

function otherEndingStop(candidates: readonly string[], what: string, why: string, failOpen: string): string {
  return `${candidates.join(", ")}: cannot determine the app's ${what}: ${why}. With uncertain pageExtensions the migration can only move a sole default-extension candidate beside the active router. Nothing was written: ${failOpen}. Make next.config's pageExtensions statically readable without an opaque wrapper, or leave just the intended file with a default ending (.ts, .tsx, .js, .jsx), and run the migration again`;
}

type ConventionApp = Pick<NextApp, "dir" | "configFile" | "inheritedConfigFile">;

/** Re-read the actual config and disk rather than trusting the cached app inventory. */
function expectedConventions(app: ConventionApp, physical: string | undefined) {
  const snapshot = physical === undefined ? undefined : JSON.parse(physical) as {
    conventions: string[];
    config: { file: string; outside: boolean; link: boolean } | null;
  };
  if (snapshot?.config?.outside || snapshot?.config?.link) {
    const { file, outside } = snapshot.config;
    throw new Error(`${file}: Next.js reads this config ${outside ? "outside the migration target" : "through a symlink"}, so the migration cannot verify the app's convention files. Nothing was written. ${outside ? "Run from a target directory that contains both the app and this config." : "Make the config a regular file before migrating."}`);
  }
  const { configFile, pageExtensions, pageExtensionsUnknown, pageExtensionsAssumed } = readPageExtensions(app.dir);
  if ((snapshot && (snapshot.config?.file ?? null) !== configFile) || configFile !== (app.configFile ?? app.inheritedConfigFile ?? null))
    throw new Error("The on-disk Next.js config doesn't match the config the migration could read for this app. Nothing was written. Make the config visible and rerun");
  const uncertain = pageExtensionsUnknown ?? pageExtensionsAssumed;
  const expected = (names: readonly string[], what: string): string | null => {
    // Shell is skipped for dry runs (which cannot write). Check the file API's view there too.
    const candidates = !snapshot ? conventionCandidates(app, names) :
      snapshot.conventions.filter(path =>
        names.some(name => path.split("/").at(-1)!.startsWith(`${name}.`))).map(path => inApp(app, path));
    const runs = candidates.filter(path => matchesConvention(app, path, names, uncertain ? DEFAULT_CONVENTION_EXTENSIONS : pageExtensions));
    if (uncertain && candidates.length && (runs.length !== 1 || candidates.length !== 1))
      throw new Error(otherEndingStop(candidates, what, uncertain.why, "the migration cannot choose which file to run"));
    if (runs.length > 1) {
      const ordered = names.flatMap(name => runs.filter(path => path.split("/").at(-1)!.startsWith(`${name}.`)));
      const why = names === REQUEST_BOUNDARIES ? "Next.js only allows one request boundary" : "multiple instrumentation files; cannot select one";
      throw new Error(`${ordered.join(", ")}: ${why}. Nothing was written: the migration won't choose one`);
    }
    return runs[0] ?? null;
  };

  return { proxy: expected(REQUEST_BOUNDARIES, "request boundary"), hook: expected(INSTRUMENTATION, "instrumentation file"), configFile };
}

function checkConventionSources(app: ConventionApp, physical: string | undefined) {
  const { proxy, hook, configFile } = expectedConventions(app, physical);
  for (const [file, names] of [[proxy, REQUEST_BOUNDARIES], [hook, INSTRUMENTATION]] as const) {
    if (file && !conventionCandidates(app, names).includes(file))
      throw new Error(`${file}: Next.js runs this convention file but the migration cannot read it. Nothing was written`);
  }
  if (proxy) next().proxyModule(proxy);
  return { proxy, hook, configFile };
}

/** Compare the current conventions to the exact server entry and Nitro plugins about to be written. */
function checkConventionFilesMoved(
  app: ConventionApp,
  changes: readonly CommitChange[],
  physical: string | undefined,
): { checked: string[] } {
  const { proxy, hook } = expectedConventions(app, physical);
  const inherited = app.inheritedConfigFile;
  if (inherited && changes.some(change => "op" in change &&
      (change.op === "move" ? [change.from, change.to] : [change.path]).some(path => normalizePath(path) === inherited)))
    throw new Error(`${inherited}: the app inherited this config; the migration won't change the shared file. Nothing was written`);
  const at = (path: string) => inApp(app, path);
  const planned = (path: string) => changes.flatMap(change =>
    "op" in change && change.op === "create" && change.path === at(path) ? [change.text] : []);
  const generated = (path: string) => {
    const texts = planned(path);
    return texts.length === 1 ? parse({ path, text: texts[0]! }).root() : null;
  };
  const server = generated("src/server.ts");
  const pipeline = generated(`${STAND_INS_DIR}/proxy-pipeline.ts`);
  const staticEntry = generated(`${STAND_INS_DIR}/static-proxy-entry.ts`);
  const instrumentation = generated(INSTRUMENTATION_ENTRY);
  const viteConfigs = ["vite.config.ts", "vite.config.mts"].flatMap(path => {
    const config = generated(path);
    return config ? [config] : [];
  });
  const vite = viteConfigs.length === 1 ? viteConfigs[0] : null;
  const importsFrom = (root: SgNode | null, specifier: string, binding: string) => root?.children().some(statement =>
    statement.kind() === "import_statement" &&
    statement.field("source")?.text().slice(1, -1) === specifier &&
    statement.children().some(child => child.kind() === "import_clause" && child.text() === binding));
  const plugins = vite?.findAll({ rule: { kind: "call_expression" } })
    .filter(call => call.field("function")?.text() === "nitro")
    .flatMap(call => call.field("arguments")?.children() ?? [])
    .filter(arg => arg.kind() === "object")
    .flatMap(arg => arg.children().filter(pair => pair.field("key")?.text() === "plugins"))
    .at(0)?.field("value");
  const hasPlugin = (path: string) => plugins?.kind() === "array" && plugins.children().some(node =>
    node.kind() === "string" && node.text().slice(1, -1) === `./${path}`);
  const stop = (file: string, what: string, why: string): never => {
    throw new Error(`${file}: Next.js runs this ${what}, but ${why}. Nothing was written: the generated app cannot be verified to run this file`);
  };

  if (proxy) {
    const rscPath = `${STAND_INS_DIR}/rsc-requests.ts`;
    const rscEntry = generated(rscPath);
    const selected = JSON.stringify(relativePath(at(rscPath), proxy));
    const missing = [
      !importsFrom(pipeline, RSC_PROXY, "{ proxyModule }") && "RSC proxy bridge import",
      !rscEntry?.find(`export * as proxyModule from ${selected};`) && "selected module import",
      !vite?.find("rscProxy()") && "RSC proxy bridge registration",
      !vite?.find(`fileURLToPath(new URL(${JSON.stringify(`./${rscPath}`)}, import.meta.url))`) && "RSC request entry registration",
      !importsFrom(server, "./start/proxy-pipeline", "{ pipeline }") && "server entry import",
      !server?.find("return runNextPipeline(request, pipeline, $NEXT);") && "server entry call",
      !importsFrom(staticEntry, "./proxy-pipeline", "{ pipeline }") && "public-file guard import",
      !staticEntry?.find("export default staticProxy(inventory, pipeline, request);") && "public-file guard call",
      !hasPlugin(`${STAND_INS_DIR}/static-proxy-entry.ts`) && "Nitro registration",
    ].filter(Boolean);
    if (missing.length)
      stop(proxy, "request boundary", `the planned server and public-file guard do not both run its pipeline (missing: ${missing.join(", ")})`);
  } else if (pipeline || staticEntry || importsFrom(server, "./start/proxy-pipeline", "{ pipeline }")) {
    throw new Error("The migration planned a request boundary where Next.js runs none. Nothing was written");
  }
  if (hook) {
    const source = relativePath(at(INSTRUMENTATION_ENTRY), hook);
    const callback = instrumentation?.find("export default definePlugin($CALLBACK);")?.getMatch("CALLBACK");
    const calls = callback?.findAll({ rule: { kind: "call_expression" } }) ?? [];
    const loadsSource = calls.some(call => call.field("function")?.text() === "import" &&
      call.field("arguments")?.children().some(arg => arg.kind() === "string" && arg.text().slice(1, -1) === source) &&
      call.ancestors().some(node => node.kind() === "variable_declarator" && node.field("name")?.text() === "hooks"));
    if (!hasPlugin(INSTRUMENTATION_ENTRY) || !importsFrom(instrumentation, "nitro", "{ definePlugin }") ||
        !loadsSource ||
        !calls.some(call => call.field("function")?.text() === "hooks.register" && call.parent()?.kind() === "await_expression") ||
        !calls.some(call => call.field("function")?.text() === "nitroApp.hooks.hook") ||
        !calls.some(call => call.field("function")?.text() === "hooks.onRequestError"))
      stop(hook, "instrumentation file", "the planned Nitro startup plugin does not load and register it");
  } else if (instrumentation) {
    throw new Error("The migration planned instrumentation where Next.js runs none. Nothing was written");
  }
  return { checked: [proxy, hook].filter((file): file is string => file !== null) };
}

/** The Tailwind PostCSS range, or a flag when the model couldn't read the PostCSS config. */
function readTailwind(app: NextApp): {
  tailwind: string | null;
  tailwindFlag: Flag | null;
} {
  const found = next().postcssTailwind(app);
  if (found === null || typeof found === "string")
    return { tailwind: found, tailwindFlag: null };
  return {
    tailwind: null,
    tailwindFlag: {
      file: found.file,
      line: found.line,
      why: `${found.why}: @tailwindcss/vite isn't added; if the app uses Tailwind, add it to vite.config.ts`,
    },
  };
}

/** next.config's object when the model found one; an opaque config is flagged, not treated as absent. */
type ReadConfig = Extract<NextConfigObject, { kind: "object" }>;

/**
 * next.config as the Next.js model reads it, or why it can't: a config that only running it
 * would give (several returns, an imported object) is left for a person, not guessed.
 */
function readNextConfig(app: NextApp): {
  config: ReadConfig | null;
  configUnreadable: { file: string; why: string } | null;
} {
  // Only copy supported settings from a proved inherited config. Don't transplant
  // an opaque shared wrapper (or rerun it in another directory).
  if (app.inheritedConfigFile && (app.pageExtensionsUnknown || app.pageExtensionsAssumed))
    return { config: null, configUnreadable: null };
  const config = next().nextConfig(app);
  if (!config || config.kind === "object")
    return { config, configUnreadable: null };
  if (app.inheritedConfigFile) return { config: null, configUnreadable: null };
  return {
    config: null,
    configUnreadable: {
      file: config.file,
      why: config.unknownOptions.map((o) => o.why).join("; "),
    },
  };
}

/** A value as one step hands it to the next: JSON, deeply read-only. */
type FromStep<T> = T extends readonly (infer U)[]
  ? readonly FromStep<U>[]
  : T extends object
    ? { readonly [K in keyof T]: FromStep<T[K]> }
    : T;

/** A font call's options, with the family name the stand-in takes in place of the one it derives. */
type FontOptions = NextFontOptions & { family?: string };

/** The Start version the migration writes for, and the API names it takes. */
const START_VERSION = "1.170.0";
const models: {
  start?: ReturnType<typeof tanstackReactStart>;
  router?: ReturnType<typeof tanstackReactRouter>;
} = {};
const start = () => (models.start ??= tanstackReactStart());
const router = () => (models.router ??= tanstackReactRouter());

/** A server function as Start writes it for the version the migration installs. */
function serverFn(code: ServerFnCode): string {
  return start().serverFnExpression(code, start().apisFor(START_VERSION));
}

/** Why a rewritten Dockerfile changes directory before it starts the server. */
const RUNS_FROM_APP_DIR =
  "Preserve Next.js's app working directory for application code.";

/** Keep nonstandard recipes intact, but identify the deleted context source and a copied shell launcher. */
function dockerLeftovers(file: string, parsed: Dockerfile, output: Rewritten, deletedConfig: string | null, standalone: boolean): Flag[] {
  const { copyOf, commandOf, joinPath, workdirAt, variableWorkdirAt } = docker();
  const flagged: Flag[] = [];
  for (const stage of parsed.stages) {
    const copies = stage.instructions.flatMap(instruction => {
      const copy = copyOf(instruction);
      const line = output.lineOf(instruction);
      if (!copy || copy.from !== null || line === null) return [];
      if (deletedConfig && copy.sources.some(source => normalizePath(source) === deletedConfig)) {
        const offset = parsed.lines.slice(instruction.start, instruction.end + 1).findIndex(text => text.includes(deletedConfig));
        flagged.push({ file, line: line + Math.max(offset, 0), why: `copies ${deletedConfig}, which the migration removed; update the Docker build context inputs` });
      }
      return [copy];
    });
    if (!standalone) continue;
    for (const instruction of stage.instructions) {
      const command = commandOf(instruction);
      const line = output.lineOf(instruction);
      if (!command || line === null || variableWorkdirAt(stage, instruction)) continue;
      const [first = "", second = ""] = command.argv;
      const script = /(?:^|\/)(?:ba|da|a|z)?sh$/.test(first) ? second : first;
      if (!/\.(?:ba)?sh$/.test(script) || /[$\\~]/.test(script)) continue;
      const absolute = (name: string, workdir: string | null) => name.startsWith("/") ? joinPath("/", name) : joinPath(workdir ?? "/@workdir", name);
      const entry = absolute(script, workdirAt(stage, instruction));
      const candidates = copies.toReversed().flatMap(copy => {
        if (variableWorkdirAt(stage, copy.instruction) || /[$\\~]/.test(copy.destination)) return [];
        const destination = absolute(copy.destination, workdirAt(stage, copy.instruction));
        const at = destination === "/" ? "/" : `${destination}/`;
        const suffix = entry.startsWith(at) ? entry.slice(at.length) : null;
        return copy.sources.flatMap(source => {
          if (/[$\\*?[\]{}~]/.test(source)) return [];
          const path = normalizePath(source);
          if (destination === entry || suffix === path.split("/").at(-1)) return [path];
          return suffix === null ? [] : [normalizePath(`${source}/${suffix}`)];
        });
      });
      for (const scriptFile of candidates) {
        const text = readIfThere(scriptFile);
        if (text === null) continue;
        text.split("\n").forEach((row, i) => {
          if (!row.trimStart().startsWith("#") && /(?:^|[;&|])\s*(?:exec\s+)?node\s+["']?(?:\.\/|\.next\/standalone\/)*server\.js(?=["'\s;&|]|$)/.test(row)) {
            flagged.push({ file: scriptFile, line: i + 1, why: `${file}:${line} launches this script; it still starts Next's standalone server.js. Update it to start .output/server/index.mjs` });
          }
        });
        break;
      }
    }
  }
  return flagged;
}

/** Import path from one file to another, both relative to the target, without the extension. */
function relativeImport(fromFile: string, toFile: string): string {
  const from = fromFile.split("/").slice(0, -1);
  const to = toFile.replace(/\.(tsx?|jsx?|mjs)$/, "").split("/");
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  const up = from.length - i;
  const rest = to.slice(i).join("/");
  return up === 0 ? `./${rest}` : `${"../".repeat(up)}${rest}`;
}

/** How a Next param is rebuilt from TanStack's params: `id`, or `slug` from `_splat`. */
interface ParamSource {
  name: string;
  from: "param" | "splat" | "optionalSplat" | "none" | "fixed";
  /** For `fixed`: the URL segments it stands for, literal or another route param's; an array for a catch-all. */
  parts?: ({ text: string } | { param: string })[];
  array?: boolean;
}

/** One file route to write, and the Next.js files it renders or calls. */
interface PlannedRoute {
  /** `page` (has a component), `layout` (wraps children), `handler` (server route only), `missing` (a layout's URL no page serves: a 404). */
  kind: "root" | "page" | "layout" | "handler" | "missing";
  /** Route file, relative to the app: `src/routes/_auth/login/index.tsx`. */
  routeFile: string;
  /** The id `createFileRoute` takes: `/_auth/login/`. */
  id: string;
  /** The Next file the route renders or calls. */
  source: string;
  /** Files that decorate this route: loading, error, not-found. */
  pending: string | null;
  error: string | null;
  notFound: string | null;
  /** Router replaces this match (not the layout that owns Next's boundary). */
  notFoundTarget?: string;
  /** A layout's own loading covers its outlet (and metadata), not its render. */
  metadataPending?: string | null;
  /** A layout known to return a Suspense around the outlet, outside this component. */
  outletSuspenseAncestor?: boolean;
  params: ParamSource[];
  /** The root route when Next.js's root layout (`source`) sits under a segment and stays a layout route of its own. */
  nestedRoot?: boolean;
  /**
   * On the root route, when the root layout renders no `<html>` and `<body>` and the one layout below
   * it that does is this file (`app/(site)/layout.tsx`): the document comes from it, and it stays a
   * layout route without them.
   */
  document?: string;
}

interface Plan {
  routes: PlannedRoute[];
  /** Files the plan does not place, with why (parallel slots, templates...). */
  skipped: { file: string; why: string }[];
  interceptions: Flag[];
  /** A catch-all's parent URL Next.js serves with another page, left a 404 here (layouts differ). */
  fallbackFlags?: Flag[];
}

interface RootParamsPlan {
  dir: string;
  names: string[];
  flagged: Flag[];
}

const ROOT_PARAMS_MODULE = "next/root-params";

/** A root-param getter belongs to the first Next layout, not to all params in a page. */
function planRootParams(
  sources: readonly string[],
  plan: FromStep<Plan>,
  routeFiles: readonly { file: string; kind: string }[],
): RootParamsPlan | null {
  const handlers = new Set(routeFiles.filter(route => route.kind === "route").map(route => route.file));
  const imports = sources.flatMap(file => {
    const text = files.read(file);
    if (!text.includes(ROOT_PARAMS_MODULE)) return [];
    const root = parse({ text, path: file, language: "tsx" }).root();
    const client = directiveOf(root)?.value === "use client";
    const invalidIn = client ? "Client Components" : handlers.has(file) ? "Route Handlers" : null;
    return specifierStrings(root)
      .filter(node => /^["']next\/root-params(?:\.js)?["']$/.test(node.text()))
      .map(node => ({
        file,
        line: node.range().start.line + 1,
        invalidIn,
        names: node.parent()?.findAll({ rule: { kind: "import_specifier" } })
          .map(binding => binding.field("name")?.text()) ?? [],
      }));
  });
  if (!imports.length) return null;
  const fail = (why: string): never => {
    throw new Error(`Cannot migrate next/root-params: ${why}. Imports: ${imports.map(({ file, line }) => `${file}:${line}`).join(", ")}`);
  };
  const root = plan.routes.find(route => route.kind === "root" && route.nestedRoot);
  if (!root) return fail("expected a nested root layout with dynamic segments");
  const dir = root.source.slice(0, root.source.lastIndexOf("/"));
  if (!root.params.length) return fail("the root layout has no dynamic segments");
  if (root.params.some(param => param.from !== "param"))
    return fail("root catch-all params are not converted; Start splats do not preserve Next's segment boundaries");
  const names = root.params.map(param => param.name);
  if (new Set(names).size !== names.length || names.some(name =>
    !/^[A-Za-z_$][\w$]*$/.test(name) || ["withRootParams", "readRootParam", "renderParams"].includes(name) ||
    /^(?:await|yield|let|static|implements|interface|package|private|protected|public|enum|arguments|eval|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|false|finally|for|function|if|import|in|instanceof|new|null|return|super|switch|this|throw|true|try|typeof|var|void|while|with)$/.test(name)
  )) return fail("the root params must have distinct supported JavaScript identifiers");
  if (plan.routes.some(route =>
    (route.kind === "page" || route.kind === "layout") &&
    (!route.source.startsWith(`${dir}/`) ||
      names.some(name => route.params.filter(param => param.name === name).length > 1))
  )) return fail("multiple root layouts or shadowed root params need manual conversion");
  const unknown = imports.flatMap(entry => entry.names).filter(name => !name || !names.includes(name));
  if (unknown.length) return fail(`no root layout param named ${[...new Set(unknown)].join(", ")}`);
  const flagged = imports.flatMap(({ file, line, invalidIn }) => invalidIn ? [{
    file, line,
    why: `next/root-params is only available in Server Components and cannot be used in ${invalidIn}; pass the params as props or read the Route Handler's params instead`,
  }] : []);
  return { dir, names, flagged };
}

interface PlanOptions {
  /** The app's directory, relative to the target: routes go to `src/routes` under it unless `routesDir` says otherwise. */
  app?: string;
  routesDir?: string;
  /** Layouts that render `<html>`. When no layout sits at the app directory's root, the shallowest of these gives the document. */
  documentLayouts?: readonly string[];
}

/**
 * Where each Next.js app router file lands in a TanStack Router file route tree: route groups
 * become pathless layouts, `[id]` becomes `$id`, catch-alls become splats, and loading, error and
 * not-found files decorate the route at their folder.
 */
function planFileRoutes(
  files: FromStep<AppRouterFile[]>,
  options: PlanOptions = {},
): Plan {
  const app =
    options.app === undefined || options.app === "." || options.app === ""
      ? ""
      : `${options.app}/`;
  const routesDir = options.routesDir ?? `${app}${ROUTES_DIR}`;
  const plan = planRoutes(files as AppRouterFile[], routesDir);
  const documents = options.documentLayouts ?? [];
  const multipleRoots = (layouts: readonly string[], intro: string) =>
    new Error(
      `${intro} ${layouts.length} layouts render <html> and <body> (${layouts.join(", ")}): Next.js's multiple root layouts, a full page load between them. TanStack Start renders one document, from src/routes/__root.tsx, so this isn't migrated: give the app one layout that renders <html> and <body> (the root layout, or one below it), then run the migration again. Nothing was written.`,
    );
  // The one document TanStack Start renders has to be the one every page had: the layout that gives it
  // has to sit above every page. A page outside it got its document from elsewhere (a layout of its own,
  // maybe through an imported component the inventory can't see), so it isn't guessed.
  const uncovered = (document: string) => {
    const dir = document.slice(0, document.lastIndexOf("/") + 1);
    return [...new Set(plan.routes.filter((route) => route.kind === "page" && !route.source.startsWith(dir)).map((route) => route.source))];
  };
  const notEveryPage = (document: string, pages: readonly string[], intro: string) =>
    new Error(
      `${intro} ${document} renders <html> and <body>, but ${pages.length} page${pages.length === 1 ? "" : "s"} render outside it (${pages.join(", ")}): Next.js gives those the document of their own layouts (perhaps an imported component's <html>, which this can't see), and TanStack Start renders one document, from src/routes/__root.tsx, for every page. So this isn't migrated: give the app one layout that renders <html> and <body> above every page (the root layout, or one below it), then run the migration again. Nothing was written.`,
    );
  const rootRoute = plan.routes.find((route) => route.kind === "root");
  if (rootRoute) {
    if (!options.documentLayouts || documents.includes(rootRoute.source)) return plan;
    const below = documents.filter((file) => file !== rootRoute.source);
    if (below.length > 1)
      throw multipleRoots(below, `${rootRoute.source} renders no <html> and <body>, and`);
    if (!below.length) return plan;
    const outside = uncovered(below[0]!);
    if (outside.length) throw notEveryPage(below[0]!, outside, `${rootRoute.source} renders no <html> and <body>;`);
    return {
      ...plan,
      routes: plan.routes.map((route) =>
        route === rootRoute ? { ...route, document: below[0]! } : route,
      ),
    };
  }
  if (documents.length > 1) throw multipleRoots(documents, "There is no root layout, and");
  const nested = plan.routes
    .filter(
      (route) => route.kind === "layout" && documents.includes(route.source),
    )
    .sort((a, b) => a.source.split("/").length - b.source.split("/").length)[0];
  if (!nested) return plan;
  const outsideNested = uncovered(nested.source);
  if (outsideNested.length) throw notEveryPage(nested.source, outsideNested, "There is no root layout;");
  const root = {
    ...nested,
    kind: "root" as const,
    routeFile: `${routesDir}/${ROOT_ROUTE_FILE}`,
    id: ROOT_ROUTE_ID,
    pending: null,
    error: null,
    notFound: null,
    nestedRoot: true,
  };
  return {
    ...plan,
    routes: [...plan.routes, root].sort((a, b) =>
      a.routeFile.localeCompare(b.routeFile),
    ),
  };
}

function planRoutes(files: AppRouterFile[], routesRoot = "src/routes"): Plan {
  const app = files.filter(
    (f) => f.file.includes("/app/") || f.file.startsWith("app/"),
  );
  const layoutDirs = new Set(
    app.filter((f) => f.kind === "layout").map((f) => dirOf(f)),
  );
  const suspenseDirs = new Set(
    app.filter((f) => f.kind === "layout" && f.slot === null && hasOutletSuspense(f.file)).map((f) => dirOf(f)),
  );
  const underOutletSuspense = (file: AppRouterFile) => {
    const start = dirOf(file);
    for (let dir = start; ; dir = dir.slice(0, dir.lastIndexOf("/"))) {
      if (!(file.kind === "layout" && dir === start) && suspenseDirs.has(dir)) return true;
      if (dir === file.routesDir || !dir.includes("/")) return false;
    }
  };
  const routes: PlannedRoute[] = [];
  const pageMatches: PageMatch[] = [];
  const skipped: Plan["skipped"] = [];
  const interceptions: Flag[] = [];
  const fallbackFlags: Flag[] = [];
  const { routeFilePath, routeIdOfFolders } = router();

  const decorate = (dir: string, kind: string) =>
    app.find((f) => f.kind === kind && dirOf(f) === dir && f.slot === null)
      ?.file ?? null;
  /**
   * A segment's loading, error and not-found apply to every route below it, as in Next.js: the
   * file in the page's own folder, else the nearest one above it. The root's not-found is the root
   * route's (`withRoot`), so a page only takes one from below the root.
   */
  const nearest = (file: AppRouterFile, kind: string, ancestorsOnly = false) => {
    const start = dirOf(file);
    for (let dir = start; ; dir = dir.slice(0, dir.lastIndexOf("/"))) {
      if (kind === "not-found" && dir === file.routesDir) return null;
      const found = ancestorsOnly && dir === start ? null : decorate(dir, kind);
      if (found) return found;
      if (dir === file.routesDir || !dir.includes("/")) return null;
    }
  };

  for (const file of app) {
    if (file.segments.some((s) => s.kind === "intercept")) {
      const flag = {
        file: file.file,
        why: `intercepting route for ${file.path} isn't migrated; keep or add a normal route at that URL and implement modal navigation in a page or layout`,
      };
      skipped.push(flag);
      interceptions.push(flag);
      continue;
    }
    if (file.slot !== null) {
      skipped.push({
        file: file.file,
        why: `parallel route slot @${file.slot}`,
      });
      continue;
    }
    const dir = dirOf(file);
    if (file.kind === "layout" && file.segments.length === 0) {
      routes.push({
        kind: "root",
        routeFile: `${routesRoot}/${ROOT_ROUTE_FILE}`,
        id: ROOT_ROUTE_ID,
        source: file.file,
        pending: null,
        error: null,
        notFound: decorate(dir, "not-found"),
        params: [],
      });
      continue;
    }
    if (file.kind !== "page" && file.kind !== "layout" && file.kind !== "route")
      continue;

    const variants = expandOptional(file.segments);
    // A segment TanStack Router's file routes can't spell back to the same URL (`$price`, `trail_`):
    // that route is skipped and flagged; the rest of the app still moves.
    try {
      for (const segment of file.segments)
        dirName(segment, segmentDir(file, segment), layoutDirs);
    } catch (error) {
      skipped.push({
        file: file.file,
        why: `${String((error as Error)?.message ?? error)}; write this route by hand`,
      });
      continue;
    }
    for (const segments of variants) {
      const dirs = segments.map((s) =>
        dirName(s, segmentDir(file, s), layoutDirs),
      );
      const params = paramSources(file.segments, segments);
      if (file.kind === "page") {
        const idDirs = idSegments(dirs);
        const splat = dirs.at(-1) === "$" && !decorate(dir, "layout");
        pageMatches.push({ index: routes.length, segments: segments.filter((s) => s.kind !== "group"), dirs, splat });
        routes.push({
          kind: "page",
          routeFile: splat
            ? routeFilePath(routesRoot, dirs.slice(0, -1), "splat")
            : routeFilePath(routesRoot, dirs, "index"),
          id: routeIdOfFolders(dirs, splat ? "splat" : "index"),
          source: file.file,
          pending: nearest(file, "loading"),
          error: nearest(file, "error"),
          notFound: nearest(file, "not-found"),
          outletSuspenseAncestor: underOutletSuspense(file),
          params,
        });
      } else {
        const idDirs = idSegments(dirs);
        const leaf =
          file.kind === "layout"
            ? "route.tsx"
            : params.some((p) => p.from === "none")
              ? "index.ts"
              : "route.ts";
        routes.push({
          kind: file.kind === "route" ? "handler" : "layout",
          routeFile: routeFilePath(
            routesRoot,
            dirs,
            leaf === "index.ts" ? "index" : "route",
            file.kind === "layout" ? "tsx" : "ts",
          ),
          id: `${routeIdOfFolders(dirs)}${leaf === "index.ts" ? "/" : ""}`,
          source: file.file,
          pending: file.kind === "layout" ? nearest(file, "loading", true) : null,
          error: file.kind === "layout" ? nearest(file, "error", true) : null,
          metadataPending: file.kind === "layout" ? nearest(file, "loading") : null,
          outletSuspenseAncestor: file.kind === "layout" && underOutletSuspense(file),
          notFound: file.kind === "layout" ? nearest(file, "not-found", true) : null,
          params,
        });
      }
    }
  }
  // Next puts a not-found boundary in a segment's outlet, below its own layout.
  // Router replaces the target match. Find the first emitted match below the
  // boundary's segment, so the owning layout stays mounted but no deeper one does.
  const layouts = new Map(routes.filter(route => route.kind === "layout").map(route => [route.id, route]));
  for (const route of routes) {
    if (route.kind !== "page" && route.kind !== "layout") continue;
    if (!route.notFound) {
      route.notFoundTarget = ROOT_ROUTE_ID;
      continue;
    }
    const boundaryDir = route.notFound.slice(0, route.notFound.lastIndexOf("/"));
    let target = route.id;
    let parentId = route.id.replace(/\/$/, "");
    while (parentId.includes("/")) {
      const layout = layouts.get(parentId);
      const dir = layout?.source.slice(0, layout.source.lastIndexOf("/"));
      if (dir?.startsWith(`${boundaryDir}/`)) target = parentId;
      parentId = parentId.slice(0, parentId.lastIndexOf("/"));
    }
    route.notFoundTarget = target;
  }
  // A layout's own URL is a 404 in Next.js when no page serves it; TanStack Router renders the
  // layout with nothing in its outlet. An index route under the layout answers notFound().
  const urlOf = (id: string) =>
    `/${id
      .split("/")
      .filter((s) => s && !s.startsWith("_") && !/^\(.*\)$/.test(s))
      .join("/")}`;
  const served = new Set(
    routes
      .filter((r) => r.kind === "page" || r.kind === "handler")
      .map((r) => urlOf(r.id)),
  );
  // `[...x]` needs a segment in Next.js, so its parent's URL goes to whichever page matches it otherwise
  // (`[locale]/[...path]` takes /en/blog beside `[locale]/blog/[...path]`). TanStack's `$` takes that URL
  // too, with nothing in it: an index route there renders the page Next.js picks, its params fixed.
  for (const catchAll of pageMatches) {
    const route = routes[catchAll.index];
    if (!route || !catchAll.splat || catchAll.segments.at(-1)?.kind !== "catchAll") continue;
    const parent = catchAll.segments.slice(0, -1);
    const id = routeIdOfFolders(catchAll.dirs.slice(0, -1), "index");
    if (served.has(urlOf(id))) continue;
    const fallback = nextFallback(parent, pageMatches.filter((m) => m !== catchAll));
    const page = fallback && routes[fallback.match.index];
    if (!fallback || !page) continue;
    // Next.js renders that page in its own layouts, and only those: the route at this URL gets the layouts on the
    // way to it, so they have to be the same set. One that wraps the page and not this URL (a guard in a group) would
    // be skipped; one that wraps this URL and not the page would run where Next.js doesn't. Then the URL stays the
    // 404 it was, and is flagged.
    const under = (child: string, layout: string) => child.startsWith(`${layout.replace(/\/$/, "")}/`);
    const layoutsOf = (routeId: string) => routes.filter((r) => r.kind === "layout" && under(routeId, r.id)).map((r) => r.source).sort();
    const here = layoutsOf(id);
    const there = layoutsOf(page.id);
    if (here.join("\0") !== there.join("\0")) {
      const only = (a: string[], b: string[]) => a.filter((source) => !b.includes(source));
      fallbackFlags.push({
        file: route.source,
        why: `${urlOf(id)} is ${page.source} with ${fallback.params.filter((p) => p.from === "fixed").map((p) => p.name).join(", ")} fixed on Next.js (${route.source} needs a segment), but not migrated: that page's layouts differ from the ones TanStack Router would wrap the URL in (${[...only(there, here).map((s) => `${s} only around the page`), ...only(here, there).map((s) => `${s} only around the URL`)].join("; ")}), so the URL answers 404. Serve it by hand with the page's layouts`,
      });
      continue;
    }
    served.add(urlOf(id));
    routes.push({
      ...page,
      routeFile: routeFilePath(routesRoot, catchAll.dirs.slice(0, -1), "index"),
      id,
      params: fallback.params,
    });
  }
  for (const layout of routes.filter((r) => r.kind === "layout")) {
    const url = urlOf(layout.id);
    if (served.has(url)) continue;
    served.add(url);
    routes.push({
      kind: "missing",
      routeFile: layout.routeFile.replace(/route\.tsx$/, "index.tsx"),
      id: `${layout.id}/`,
      source: layout.source,
      pending: null,
      error: null,
      notFound: null,
      params: [],
    });
  }
  return {
    routes: routes.sort((a, b) => a.routeFile.localeCompare(b.routeFile)),
    skipped,
    interceptions,
    fallbackFlags,
  };
}

/**
 * The index route under a layout no page serves the URL of: Next.js answered it with its root not-found and never
 * ran the layout. The not-found is the root route's, so only the root's loader runs (TanStack runs loaders up to
 * the not-found's boundary) and nothing of the layouts in between is rendered or sent, on a document request and
 * a client navigation alike. A layout guard above it applies the same rule first (noPageNotFound), so it
 * doesn't run either.
 */
function emitMissingPage(route: PlannedRoute, ctx: EmitContext): string {
  return `import { createFileRoute } from "${ROUTER_PACKAGE}";
import { noPageNotFound } from ${JSON.stringify(ctx.support(route.routeFile, "no-page"))};

${router().fileRouteStatement(route.id, [
  {
    note: `Next.js had no page here, only ${route.source.split("/").pop()}, so the URL was its root 404, without the layouts.`,
  },
  { name: "beforeLoad", value: "({ matches }) => {\n    noPageNotFound(matches);\n  }" },
  { note: "Not a page: the server's checks (src/start/next/request.ts) don't take this URL as one." },
  { name: "staticData", value: "{ nextToStartNoPage: true }" },
])}`;
}

/** A planned page route and the URL segments Next.js matches it by (groups left out). */
interface PageMatch {
  /** Its index in the planned routes. */
  index: number;
  segments: Segment[];
  /** Its route folders, as planned. */
  dirs: string[];
  /** Planned as a `$` splat route. */
  splat: boolean;
}

const MATCH_RANK: Partial<Record<Segment["kind"], number>> = { static: 3, dynamic: 2, catchAll: 1, optionalCatchAll: 0 };

/**
 * The page Next.js serves for `url`'s segments (a static one is that literal, a dynamic one any value
 * of that param) and its params as fixed parts of the URL: at each segment, static beats dynamic beats
 * catch-all beats optional catch-all. A page that only matches some values of a dynamic segment is out.
 */
function nextFallback(url: Segment[], pages: readonly PageMatch[]): { match: PageMatch; params: ParamSource[] } | null {
  const part = (segment: Segment): { text: string } | { param: string } =>
    segment.kind === "static" ? { text: segment.name } : { param: segment.name };
  let best: { match: PageMatch; params: ParamSource[]; rank: number[] } | null = null;
  for (const match of pages) {
    const params: ParamSource[] = [];
    const rank: number[] = [];
    let ok = true;
    let i = 0;
    for (const segment of match.segments) {
      const at = url[i];
      if (segment.kind === "catchAll" || segment.kind === "optionalCatchAll") {
        if (segment.kind === "catchAll" && i >= url.length) { ok = false; break; }
        params.push({ name: segment.name, from: "fixed", array: true, parts: url.slice(i).map(part) });
        rank.push(MATCH_RANK[segment.kind] ?? 0);
        i = url.length;
        continue;
      }
      if (!at || (at.kind !== "static" && at.kind !== "dynamic")) { ok = false; break; }
      if (segment.kind === "static") {
        if (at.kind !== "static" || at.name !== segment.name) { ok = false; break; }
      } else if (segment.kind === "dynamic") {
        // The same param in the URL stays the route's own; a literal segment fixes it.
        params.push(at.kind === "dynamic" && at.name === segment.name ? { name: segment.name, from: "param" } : { name: segment.name, from: "fixed", parts: [part(at)] });
      } else { ok = false; break; }
      rank.push(MATCH_RANK[segment.kind] ?? 0);
      i++;
    }
    if (!ok || i !== url.length) continue;
    const first = best ? rank.findIndex((value, k) => value !== best?.rank[k]) : 0;
    if (!best || (first >= 0 && (rank[first] ?? -1) > (best.rank[first] ?? -1))) best = { match, params, rank };
  }
  return best && { match: best.match, params: best.params };
}

/** Route id segments: `[.]` escapes become dots. A `(group)` folder stays in the id, as TanStack Router's generator writes it, though not in the URL. */
function idSegments(dirs: string[]): string[] {
  return dirs.map((d) => d.replace(/\[\.\]/g, "."));
}

function dirOf(file: AppRouterFile): string {
  return file.file.slice(0, file.file.lastIndexOf("/"));
}

/** The app directory a segment belongs to, so groups can be checked for a layout. */
function segmentDir(file: AppRouterFile, segment: Segment): string {
  const index = file.segments.indexOf(segment);
  return [
    file.routesDir,
    ...file.segments.slice(0, index + 1).map((s) => s.raw),
  ].join("/");
}

/** A folder name the Router model could spell; one it reports as unknown throws its why, which skips that route. */
function spelled(segment: string | { why: string }): string {
  if (typeof segment === "string") return segment;
  throw new Error(segment.why);
}

function dirName(
  segment: Segment,
  appDir: string,
  layoutDirs: Set<string>,
): string {
  const { routeSegment } = router();
  switch (segment.kind) {
    case "static":
      return spelled(routeSegment.literal(segment.name));
    case "dynamic":
      return spelled(routeSegment.param(segment.name));
    case "catchAll":
    case "optionalCatchAll":
      return routeSegment.splat();
    case "group":
      return spelled(
        layoutDirs.has(appDir)
          ? routeSegment.pathlessLayout(segment.name)
          : routeSegment.group(segment.name),
      );
    default:
      throw new Error(`no TanStack segment for ${segment.raw}`);
  }
}

/** `[[...x]]` serves both with and without the segment: one route each. */
function expandOptional(segments: Segment[]): Segment[][] {
  const index = segments.findIndex((s) => s.kind === "optionalCatchAll");
  if (index < 0) return [segments];
  return [segments.slice(0, index), segments];
}

function paramSources(all: Segment[], used: Segment[]): ParamSource[] {
  const out: ParamSource[] = [];
  for (const segment of all) {
    if (segment.kind === "dynamic")
      out.push({ name: segment.name, from: "param" });
    if (segment.kind === "catchAll")
      out.push({ name: segment.name, from: "splat" });
    if (segment.kind === "optionalCatchAll")
      out.push({
        name: segment.name,
        from: used.includes(segment) ? "optionalSplat" : "none",
      });
  }
  return out;
}

/** The expression that rebuilds Next's `params` object from TanStack's `params`. */
function paramsExpression(params: ParamSource[], from = "params"): string {
  if (!params.length) return "{}";
  const fields = params.map((p) => {
    const key = /^[A-Za-z_$][\w$]*$/.test(p.name)
      ? p.name
      : JSON.stringify(p.name);
    switch (p.from) {
      case "param":
        return `${key}: ${from}${key === p.name ? `.${p.name}` : `[${key}]`}`;
      case "splat":
        return `${key}: (${from}._splat ?? "").split("/")`;
      case "optionalSplat":
        return `${key}: ${from}._splat ? ${from}._splat.split("/") : undefined`;
      case "none":
        return `${key}: undefined`;
      case "fixed": {
        const values = (p.parts ?? []).map((part) => "text" in part ? JSON.stringify(part.text)
          : `${from}${/^[A-Za-z_$][\w$]*$/.test(part.param) ? `.${part.param}` : `[${JSON.stringify(part.param)}]`}`);
        return `${key}: ${p.array ? `[${values.join(", ")}]` : values[0] ?? "undefined"}`;
      }
    }
  });
  return `{ ${fields.join(", ")} }`;
}

/**
 * A route's params as src/start/next/route-params.ts's ParamSpec: each Next.js param, how TanStack's params hold it,
 * and its segment's index in the route's URL (the id without pathless layouts and groups, as `urlOf` reads it).
 */
function paramSpec(route: PlannedRoute): string {
  const url = route.id.split("/").filter((s) => s && !s.startsWith("_") && !/^\(.*\)$/.test(s));
  // A fixed param isn't in the matched path: nextParamsExpression adds it.
  return JSON.stringify(route.params.filter((p) => p.from !== "fixed").map((p) => {
    if (p.from === "none") return [p.name, p.from, -1];
    // Spelled as dirName and idSegments spell it in the id.
    const token = (p.from === "param" ? spelled(router().routeSegment.param(p.name)) : router().routeSegment.splat()).replace(/\[\.\]/g, ".");
    const index = url.indexOf(token);
    if (index < 0) throw new Error(`${route.source}: no segment ${token} in route ${route.id} for the param ${p.name}`);
    return [p.name, p.from, index];
  }));
}

/** Whether a route reads params from a URL segment (an optional catch-all's bare variant reads none). */
const readsSegments = (route: PlannedRoute) => route.params.some((p) => p.from !== "none");

/**
 * Next.js's params, as pages and layouts (`page`), generateMetadata and generateViewport (`metadata`) or route handlers (`handler`) get them, from
 * TanStack's params (`from`) and the encoded path the router matched (`path`): src/start/next/route-params.ts.
 */
function nextParamsExpression(route: PlannedRoute, imports: Imports, ctx: EmitContext, from: string, path: string, form: "page" | "metadata" | "handler"): string {
  // A param fixed by the route (the page Next.js serves a catch-all's parent URL with) isn't in the matched path.
  const fixed = route.params.filter((p) => p.from === "fixed");
  const matched = { ...route, params: route.params.filter((p) => p.from !== "fixed") };
  let base: string;
  if (!readsSegments(matched)) base = paramsExpression(matched.params, from);
  else {
    imports.add(ctx.support(route.routeFile, "next/route-params"), "nextParams");
    base = `nextParams(${from}, ${path}, ${paramSpec(matched)}, ${JSON.stringify(form)})`;
  }
  if (!fixed.length) return base;
  // As nextParams shapes an item: encoded for pages and layouts, decoded for metadata and handlers.
  const item = (part: { text: string } | { param: string }) => "text" in part
    ? JSON.stringify(form === "page" ? encodeURIComponent(part.text) : part.text)
    : form === "page" ? `encodeURIComponent(String(${from}[${JSON.stringify(part.param)}] ?? ""))` : `String(${from}[${JSON.stringify(part.param)}] ?? "")`;
  const fields = fixed.map((p) => {
    const values = (p.parts ?? []).map(item);
    return `${JSON.stringify(p.name)}: ${p.array ? `[${values.join(", ")}]` : values[0] ?? "undefined"}`;
  });
  return `{ ...${base}, ${fields.join(", ")} }`;
}

/** Start's source directory, and where the stand-ins for next/* modules go, both under the app. */
const START_SRC = "src";
const STAND_INS_DIR = `${START_SRC}/start`;
const INSTRUMENTATION_ENTRY = `${STAND_INS_DIR}/instrumentation-entry.ts`;
/** The folder of this package the stand-ins are copied from, and the one that is only written for router tests. */
const STAND_IN_TEMPLATES = "stand-ins";
const TEST_ROUTER_FILE = "next/test-router.tsx";

const inApp = (app: Pick<NextApp, "dir">, path: string) =>
  app.dir === "." || app.dir === "" ? path : `${app.dir}/${path}`;
const fromApp = (app: Pick<NextApp, "dir">, path: string) =>
  app.dir === "." || app.dir === "" ? path : path.slice(app.dir.length + 1);

/** What a writer hands back: the changes for `commitChanges()`, and the files they create or edit. */
interface Written {
  changes: CommitChange[];
  written: string[];
}

/** `to` (relative to the target, extension kept) as seen from the file `from`. */
function relativePath(from: string, to: string): string {
  const fromDir = from.split("/").slice(0, -1);
  const parts = to.split("/");
  let i = 0;
  while (i < fromDir.length && i < parts.length - 1 && fromDir[i] === parts[i])
    i++;
  return `${"../".repeat(fromDir.length - i) || "./"}${parts.slice(i).join("/")}`;
}

/** JSON with comments and trailing commas, as tsconfig.json allows. */
function parseJsonc(text: string): any {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '"') {
      const end = /"(?:[^"\\]|\\.)*"/y;
      end.lastIndex = i;
      const string = end.exec(text)?.[0] ?? c;
      out += string;
      i += string.length - 1;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2);
      if (i < 0) break;
      i++;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

function readAppTsconfig(app: NextApp) {
  const configs = ["tsconfig.json", "jsconfig.json"].map(file => inApp(app, file));
  const file = configs.find(path => files.exists(path));
  if (!file) return null;
  const cache = new Map<string, Record<string, unknown> | undefined>();
  const read = (path: string) => {
    if (!cache.has(path)) {
      let json: unknown;
      try {
        if (files.exists(path)) json = parseJsonc(files.read(path));
      } catch {
        // The resolver reports an unreadable extends; don't flatten a partial map.
      }
      cache.set(path, json && typeof json === "object" && !Array.isArray(json) ? json as Record<string, unknown> : undefined);
    }
    return cache.get(path);
  };
  const virtualStore = (dir: string, name: string) => {
    const prefix = dir === "." ? "" : `${dir}/`;
    const glob = `${prefix}node_modules/.pnpm/${name.replace("/", "+")}@*/node_modules/${name}/package.json`;
    return (files.list as (glob: string, options: { includeIgnored: true }) => string[])(glob, { includeIgnored: true })
      .map(path => path.slice(0, -"/package.json".length));
  };
  return { file, ...effectiveTsconfig(file, read, path => read(path) !== undefined, read, virtualStore) };
}

/** The directories the writers fill, relative to the target: the app's own code is everything outside them. */
function writtenDirs(app: Pick<NextApp, "dir">): string[] {
  return [inApp(app, STAND_INS_DIR), inApp(app, ROUTES_DIR)];
}

const METADATA_BODIES = {
  robots: {
    body: (value: string) => `robotsToText(${value})`,
  },
  sitemap: {
    body: (value: string) => `sitemapToXml(${value})`,
  },
  manifest: {
    body: (value: string) => `JSON.stringify(${value})`,
  },
} as const;
const STATIC_METADATA_CACHE = ', "Cache-Control": process.env.NODE_ENV === "production" ? "public, max-age=0, must-revalidate" : "no-cache, no-store"';

/**
 * robots, sitemap and manifest modules and assets as server routes. One that makes a sitemap
 * per id, or whose URL another route already serves, is skipped.
 */
function metadataRouteFiles(
  metadataFiles: readonly MetadataFile[],
  app: NextApp,
  plan: Plan,
): {
  changes: CommitChange[];
  written: string[];
  rscHandlers: string[];
  skipped: { file: string; why: string }[];
} {
  const taken = new Set(
    plan.routes.map((route) =>
      route.id.replace(/\/\([^/]*\)/g, "").replace(/\/$/, ""),
    ),
  );
  const changes: CommitChange[] = [];
  const written: string[] = [];
  const rscHandlers: string[] = [];
  const skipped: { file: string; why: string }[] = [];
  for (const route of metadataFiles) {
    const source = route.file;
    if (route.unsupported) {
      skipped.push({ file: source, why: route.unsupported });
      continue;
    }
    if (taken.has(route.path)) {
      skipped.push({ file: source, why: `${route.path} is already a route` });
      continue;
    }
    if (route.perId) {
      skipped.push({
        file: source,
        why: "generateSitemaps: one sitemap per id",
      });
      continue;
    }
    const routeFile = inApp(
      app,
      `${ROUTES_DIR}/${route.path.slice(1).replaceAll(".", "[.]")}.ts`,
    );
    const awaited = route.async;
    const serialize =
      route.static || route.name === "manifest"
        ? []
        : [
            `import { ${route.name === "robots" ? "robotsToText" : "sitemapToXml"} } from ${JSON.stringify(relativeImport(routeFile, inApp(app, `${STAND_INS_DIR}/metadata.ts`)))};`,
          ];
    const sourceImport = route.static
      ? [`import body from ${JSON.stringify(`${relativePath(routeFile, source)}?raw`)};`]
      : [];
    const body = route.static ? "body" : METADATA_BODIES[route.name].body(`${awaited ? "await " : ""}(await loadHandler()).default()`);
    const cache = route.static ? STATIC_METADATA_CACHE : "";
    taken.add(route.path);
    written.push(routeFile);
    if (!route.static) rscHandlers.push(source);
    changes.push(
      createFile(
        routeFile,
        `// Next.js served ${source.slice(app.appDir.length + 1)} as ${route.path}. Written by the Next.js to TanStack Start codemod.
import { createFileRoute } from "${ROUTER_PACKAGE}";
${[...sourceImport, ...serialize].join("\n")}
${route.static ? "" : `${rscHandlerLoader(routeFile, source)}\n`}
${router().fileRouteStatement(route.path, [{ name: "server", value: start().serverHandlersOption([["GET", `${route.static ? "" : "async "}() => new Response(${body}, { headers: { "Content-Type": ${JSON.stringify(route.contentType)}${cache} } })`]]) }])}`,
      ),
    );
  }
  return { changes, written, skipped, rscHandlers };
}

/**
 * opengraph-image, twitter-image, icon and apple-icon modules as server routes at the URL Next.js
 * served them from. `heads` gives the route at the same folder the `metadataToHead()` argument
 * that adds their head tags, by route file.
 */
function imageRouteFiles(
  imageFiles: readonly ImageFile[],
  app: NextApp,
  plan: Plan,
): {
  changes: CommitChange[];
  written: string[];
  skipped: { file: string; why: string }[];
  heads: Map<string, string>;
} {
  const changes: CommitChange[] = [];
  const written: string[] = [];
  const skipped: { file: string; why: string }[] = [];
  const byDir = new Map<string, Record<string, string[]>>();
  const taken = new Set(plan.routes.map(route => route.id.replace(/\/\([^/]*\)/g, "").replace(/\/$/, "")));
  for (const { file: source, dirs, name, key, perId, asset } of imageFiles) {
    if (perId) {
      skipped.push({
        file: source,
        why: asset
          ? `${name}: static metadata under dynamic routing, a slot or an intercept needs a manual route and head tag`
          : `${name}: Next.js served one image per id or path; write its route by hand`,
      });
      continue;
    }
    const segments = dirs
      .filter((d) => !/^\(.*\)$/.test(d))
      .map((d) => d.replace(/^\[(.+)\]$/, "$$$1"));
    const leaf = asset?.leaf ?? name;
    const id = `/${[...segments, leaf].join("/")}`;
    if (taken.has(id)) {
      skipped.push({ file: source, why: `${id}: the image URL is already a route; add its metadata tag by hand` });
      continue;
    }
    taken.add(id);
    const routeFile = inApp(
      app,
      `${ROUTES_DIR}/${[...segments, `${leaf.replaceAll(".", "[.]")}.ts`].join("/")}`,
    );
    const params = segments.filter((s) => s.startsWith("$"));
    const svg = asset?.contentType === "image/svg+xml";
    written.push(routeFile);
    changes.push(
      createFile(
        routeFile,
        asset
          ? `// Next.js served ${source.slice(app.appDir.length + 1)} as ${id}.
import { createFileRoute } from "${ROUTER_PACKAGE}";
import asset from ${JSON.stringify(`${relativePath(routeFile, source)}?${svg ? "raw" : "inline"}`)};

${router().fileRouteStatement(id, [{ name: "server", value: start().serverHandlersOption([["GET", `${svg ? "() => new Response(asset," : "async () => new Response(await (await fetch(asset)).arrayBuffer(),"} { headers: { "Content-Type": ${JSON.stringify(asset.contentType)}${STATIC_METADATA_CACHE} } })`]]) }])}`
          : `// Next.js served ${source.slice(app.appDir.length + 1)} as ${id}. Written by the Next.js to TanStack Start codemod.
import { createFileRoute } from "${ROUTER_PACKAGE}";
import Image from ${JSON.stringify(relativeImport(routeFile, source))};
import { syncable } from ${JSON.stringify(relativeImport(routeFile, inApp(app, `${STAND_INS_DIR}/next/syncable.ts`)))};

// Image functions written for Next.js 14 take params as a plain object, later ones as a promise.
const render = Image as unknown as (props: { params: unknown }) => Response | Promise<Response>;

${router().fileRouteStatement(id, [{ name: "server", value: start().serverHandlersOption([["GET", `async (${params.length ? "{ params }" : ""}) => render({ params: syncable(${params.length ? "params" : "{}"}) })`]]) }])}`,
      ),
    );
    const url = `/${[...segments.map((s) => (s.startsWith("$") ? `\${data.params.${s.slice(1)}}` : s)), leaf].join("/")}`;
    const href = asset
      ? `import.meta.env.BASE_URL.replace(/\\/$/, "") + ${JSON.stringify(url)}`
      : params.length ? `\`${url}\`` : JSON.stringify(url);
    const tag = asset?.alt ? `{ url: ${href}, alt: ${JSON.stringify(asset.alt)} }` : href;
    const dir = dirs.join("/");
    const entries = byDir.get(dir) ?? {};
    entries[key] = [...(entries[key] ?? []), tag];
    byDir.set(dir, entries);
  }
  const heads = new Map<string, string>();
  for (const [dir, images] of byDir) {
    const at = plan.routes.filter(
      (r) =>
        r.kind !== "handler" &&
        r.kind !== "missing" &&
        r.source
          .slice(app.appDir.length + 1)
          .split("/")
          .slice(0, -1)
          .join("/") === dir,
    );
    const route =
      at.find((r) => r.kind === "layout") ??
      at.find((r) => r.kind === "root") ??
      at.find((r) => r.kind === "page");
    if (route)
      heads.set(
        route.routeFile,
        `{ ${Object.entries(images)
          .map(([k, values]) => `${k}: ${values.length === 1 ? values[0] : `[${values.join(", ")}]`}`)
          .join(", ")} }`,
      );
  }
  return { changes, written, skipped, heads };
}

/**
 * One flag per parallel route slot folder (`@modal`) the plan left out: Start has no slots, so
 * what the slot rendered needs a page or layout of its own.
 */
function slotFlags(plan: Plan): Flag[] {
  const folders = new Map<string, string[]>();
  for (const { file } of plan.skipped) {
    const folder = file.match(/^(.*?\/@[^/]+)\//)?.[1];
    if (folder) folders.set(folder, [...(folders.get(folder) ?? []), file]);
  }
  return [...folders].map(([folder, inside]) => ({
    file: inside.find((f) => /\/page\.[jt]sx?$/.test(f)) ?? inside[0]!,
    why: `parallel route slot ${folder.split("/").at(-1)} isn't migrated (${inside.length} file${inside.length === 1 ? "" : "s"}); Start has no slots, so render it from a page or layout`,
  }));
}

const fontsCssFileOf = (app: NextApp) =>
  inApp(app, `${STAND_INS_DIR}/next/fonts.css`);

/** What the Next.js model read of the app's routes: `routeModules()`, `parallelSlots()`, `metadataFiles()`, `imageFiles()` and `fonts()`. */
interface RouteFacts {
  routeModules: Record<string, RouteModuleFacts>;
  parallelSlots: Record<string, string[]>;
  metadataFiles: MetadataFile[];
  imageFiles: ImageFile[];
  fonts: Pick<FontScan, "calls">;
}

/** Edits of `edits` that don't fall inside one of `claimed`: the text those rewrite is theirs. */
function outside(
  edits: readonly Edit[],
  claimed: readonly CommitChange[],
): Edit[] {
  const ranges = claimed.flatMap((change) =>
    "startPos" in change ? [change] : [],
  );
  return edits.filter((edit) => {
    const inserts = edit.startPos === edit.endPos;
    return !ranges.some((range) =>
      inserts
        ? range.startPos < edit.startPos && edit.endPos < range.endPos
        : range.startPos <= edit.startPos && edit.endPos <= range.endPos,
    );
  });
}

/**
 * The planned route files: each page, layout and route handler rendered or called from a file
 * route, the root layout as the root route, the metadata and image files as server routes, and
 * each pages API route as a server route that calls its handler. The root layout itself loses its
 * `<html>` and `<body>`, which move to the root route; it is rewritten here in full, so `appCode`
 * leaves it alone (`rootLayout`).
 */
function fileRoutes(
  app: NextApp,
  planned: FromStep<Plan>,
  inventory: FromStep<RouteFacts>,
  pagesApi: FromStep<PagesApiClassification> = { routes: [], diagnostics: [] },
  rootParams: FromStep<RootParamsPlan> | null = null,
): Written & {
  routes: number;
  rscHandlers: string[];
  skipped: { file: string; why: string }[];
  flagged: Flag[];
  rootLayout: string | null;
  /** The layout below the root that renders the document (`PlannedRoute.document`), rewritten here in full too. */
  documentLayout: string | null;
} {
  const plan = planned as Plan;
  const rscHandlers: string[] = [];
  const fonts = inventory.fonts as { calls: FontCall[] };
  const facts = (file: string): RouteModuleFacts => {
    const found = inventory.routeModules[file];
    if (!found)
      throw new Error(
        `${file}: no route module facts for it; pass the Next.js model's routeModules(app)`,
      );
    return found as RouteModuleFacts;
  };
  const slots = (layoutFile: string) => [
    ...(inventory.parallelSlots[layoutFile] ?? []),
  ];
  const standIn = (from: string, module: string) =>
    relativeImport(from, inApp(app, `${STAND_INS_DIR}/${module}.ts`));
  const images = imageRouteFiles(inventory.imageFiles as ImageFile[], app, plan);
  const changes: CommitChange[] = [];
  const written: string[] = [];
  const skipped = [...plan.skipped];
  const flags = [...slotFlags(plan), ...plan.interceptions, ...(plan.fallbackFlags ?? []), ...pagesApiFlags(pagesApi)];
  let appRouteFiles = 0;
  let rootLayout: string | null = null;
  let documentLayout: string | null = null;
  const unsupportedBoundaries = new Map<string, { why: string; routes: Set<string> }>();
  const serverRenderedNotFound = new Map<string, string[]>();
  const boundaryReason = (file: string) => {
    const { async, asyncJsxDescendant, serverOnlyImport } = facts(file).component;
    return serverOnlyImport
      ? `reaches ${serverOnlyImport.file}, which imports ${serverOnlyImport.specifier} (server-only)`
      : async ? "is an async component" : asyncJsxDescendant ? `renders async component ${asyncJsxDescendant}` : null;
  };
  const browserBoundary = (file: string | null, kind: string, routeId: string) => {
    if (!file) return null;
    const reason = boundaryReason(file);
    if (!reason) return file;
    const incomplete = facts(file).component.serverOnlyImport?.incomplete;
    const gap = unsupportedBoundaries.get(file) ?? {
      why: incomplete
        ? `kept Start's default ${kind} because ${incomplete}; make the lockfile readable and visible to the migration (or install dependencies), then rerun to keep ${file}`
        : `${kind} ${reason}; Start uses its default boundary instead. Use a synchronous client-safe component to keep this UI`,
      routes: new Set<string>(),
    };
    gap.routes.add(routeId);
    unsupportedBoundaries.set(file, gap);
    return null;
  };
  // The <html>/<body> attributes the document layout computes as it renders: its route's beforeLoad gives them to the document.
  const planRoot = plan.routes.find((route) => route.kind === "root");
  const shellSource = planRoot ? planRoot.document ?? planRoot.source : null;
  const documentAttributes = (() => {
    if (!planRoot || !shellSource) return undefined;
    const parsed = (file: string) => parse({ text: files.read(file), path: file }).root();
    const layout = parsed(planRoot.source);
    const { html, body, renderLocals } = documentShell(layout, planRoot, shellSource === planRoot.source ? layout : parsed(shellSource));
    if (!html || !body) return undefined;
    const found = documentSlice(html.element.getRoot().root(), html, body, renderLocals);
    return found.slice && facts(shellSource).client ? { slice: null, why: "it is a Client Component" } : found;
  })();
  // The route that renders the document layout, when that isn't the root route itself.
  const shellLayoutSlice = planRoot && (planRoot.document || planRoot.nestedRoot) ? documentAttributes?.slice ?? undefined : undefined;
  // Where a server layout guard's notFound() shows (emitServerLayout): that route's head adds the
  // throwing layout's metadata. The root's head always can.
  const guardBoundaries = new Set(plan.routes.flatMap((route) =>
    route.kind === "layout" && route.notFoundTarget && !facts(route.source).client && facts(route.source).guards
      ? [route.notFoundTarget] : []));
  for (const plannedRoute of plan.routes) {
    const boundary = plannedRoute.notFound;
    const page = plannedRoute.kind === "page" ? facts(plannedRoute.source) : null;
    // Only this path has a loader that can prepare Flight data before the
    // router handles a 404. Do not make existing loading boundaries blocking.
    // A route under a loading boundary or a proven <Suspense> streams; its notFound() is the stream's.
    const serverNotFound = boundary && page && !page.client && !plannedRoute.pending && !plannedRoute.outletSuspenseAncestor &&
      (page.guards || mayBeAsync(page) || page.component.returnsNothing) &&
      boundaryReason(boundary) && !facts(boundary).component.serverOnlyImport?.incomplete &&
      !facts(boundary).client && !facts(boundary).component.takesProps
      ? boundary : null;
    if (serverNotFound)
      serverRenderedNotFound.set(serverNotFound, [...(serverRenderedNotFound.get(serverNotFound) ?? []), plannedRoute.id]);
    const route = {
      ...plannedRoute,
      pending: browserBoundary(plannedRoute.pending, "loading boundary", plannedRoute.id),
      error: browserBoundary(plannedRoute.error, "error boundary", plannedRoute.id),
      notFound: serverNotFound ? null : browserBoundary(plannedRoute.notFound, "not-found boundary", plannedRoute.id),
      metadataPending: browserBoundary(plannedRoute.metadataPending ?? null, "loading boundary", plannedRoute.id),
    };
    if (route.kind === "handler" && facts(route.source).upgrade) {
      const why = "the next-ws UPGRADE export is not migrated; wire the WebSocket handler into the target server";
      flags.push({ file: route.source, why });
      if (!facts(route.source).handlers.length) {
        skipped.push({ file: route.source, why });
        continue;
      }
    }
    appRouteFiles++;
    if (route.kind === "handler") rscHandlers.push(route.source);
    written.push(route.routeFile);
    if (route.kind === "root") {
      const layout = parse({
        text: files.read(route.source),
        path: route.source,
      }).root();
      const rootFonts = fonts.calls.length
        ? {
            css: relativePath(route.routeFile, fontsCssFileOf(app)),
            google: googleFontsHref(fonts.calls),
          }
        : undefined;
      const document = route.document
        ? { layout: parse({ text: files.read(route.document), path: route.document }).root(), source: route.document }
        : undefined;
      const root = migrateRoot(
        layout,
        route,
        facts(route.source),
        standIn,
        rootFonts,
        images.heads.get(route.routeFile),
        document,
        documentAttributes,
      );
      flags.push(...root.flagged);
      const codeOf = (file: string) =>
        moduleEdits(
          parse({ text: files.read(file), path: file, language: "tsx" }).root(),
          file,
          inApp(app, STAND_INS_DIR),
          { isRouteModule: true, isInstrumentation: false },
        ).edits;
      rootLayout = route.source;
      written.push(route.source);
      changes.push(
        ...root.edits,
        ...outside(codeOf(route.source), root.edits),
        createFile(route.routeFile, root.routeText),
      );
      if (route.document) {
        // The document layout's own route is written below like any layout; its module is edited here.
        documentLayout = route.document;
        written.push(route.document);
        changes.push(...root.documentEdits, ...outside(codeOf(route.document), root.documentEdits));
      }
      continue;
    }
    changes.push(
      createFile(
        route.routeFile,
        emitRoute(route, {
          facts,
          support: standIn,
          slots,
          fileImages: images.heads.get(route.routeFile),
          serverNotFound,
          guardBoundary: guardBoundaries.has(route.id),
          rootParamNames: rootParams && route.source.startsWith(`${rootParams.dir}/`)
            ? rootParams.names : undefined,
          documentSlice: route.kind === "layout" && route.source === shellSource ? shellLayoutSlice : undefined,
        }),
      ),
    );
  }
  const metadata = metadataRouteFiles(
    inventory.metadataFiles as MetadataFile[],
    app,
    plan,
  );
  changes.push(...metadata.changes, ...images.changes);
  written.push(...metadata.written, ...images.written);
  const pagesApiModule = inApp(app, `${STAND_INS_DIR}/${PAGES_API_STAND_IN}.ts`);
  let pagesApiFiles = 0;
  for (const route of pagesApi.routes as PagesApiPlan[]) {
    for (const file of route.routes) {
      pagesApiFiles++;
      written.push(file.routeFile);
      changes.push(
        createFile(
          file.routeFile,
          emitPagesApiRoute(route, file, pagesApiModule),
        ),
      );
    }
  }
  return {
    changes,
    written,
    rscHandlers: [...rscHandlers, ...metadata.rscHandlers],
    routes:
      appRouteFiles +
      metadata.changes.length +
      images.changes.length +
      pagesApiFiles,
    skipped: [...skipped, ...metadata.skipped, ...images.skipped],
    flagged: [
      ...flags,
      ...[...unsupportedBoundaries].map(([file, gap]) => ({
        file,
        why: `${gap.why} (affected routes: ${[...gap.routes].sort().join(", ")})`,
      })),
      ...[...serverRenderedNotFound].map(([file, routes]) => ({
        file,
        why: `custom server not-found is rendered only for notFound() thrown during the page loader (${routes.sort().join(", ")}); unmatched URLs and render-time failures outside that loader use Start's boundary`,
      })),
      ...images.skipped,
      ...metadata.skipped,
      ...plan.routes.flatMap((route) => {
        if (route.kind !== "page" && route.kind !== "layout") return [];
        const module = facts(route.source);
        if (module.client || (module.metadata !== "function" && !(route.pending && (module.viewport === "function" || (route.kind === "layout" && module.guards))))) return [];
        return [{
          file: route.source,
          why: "Start can await dynamic head or layout guards before sending HTML. A recovered metadata failure is shown in the route, but can flush later than Next.js. Check timing and move non-blocking data behind Suspense if needed.",
        }];
      }),
      ...plan.skipped.filter((s) => s.why.endsWith("write this route by hand")),
      // A page.mdx that vite.config's @mdx-js/rollup compiles (next.config's @next/mdx, converted) is
      // known: it renders as under Next.js.
      ...routeModuleFlags(inventory.routeModules as Record<string, RouteModuleFacts>)
        .filter((flag) => !(flag.why.startsWith("route uses an extension whose compiler output is unknown") && mdxCompiles(app, flag.file))),
    ],
    rootLayout,
    documentLayout,
  };
}

/**
 * What the route modules do that a Start route doesn't: exports the Next.js model couldn't trace
 * (they may hide a component or a handler), and route segment config Start has no counterpart for.
 * Start renders and runs every route per request, so `dynamic = "force-dynamic"` and
 * `revalidate = 0` need nothing.
 */
function routeModuleFlags(modules: Record<string, RouteModuleFacts>): Flag[] {
  const flags: Flag[] = [];
  for (const [file, facts] of Object.entries(modules)) {
    if (facts.generateStaticParams) flags.push({
      file,
      why: "generateStaticParams is not used by Start; list those paths in the Start prerender configuration if they must be generated at build time",
    });
    for (const unknown of facts.unknownExports ?? [])
      flags.push({
        file: unknown.file,
        line: unknown.line,
        why: `${unknown.why}; the route is written from what could be read, so check it`,
      });
    for (const [key, entry] of Object.entries(facts.segmentConfig ?? {})) {
      if (!entry) continue;
      if (entry.kind === "unknown") {
        flags.push({
          file,
          why: `export const ${key} isn't a literal Next.js can read, and Start has no route segment config: it's ignored`,
        });
        continue;
      }
      const value = entry.value;
      const why =
        key === "revalidate" && value !== 0 && value !== undefined
          ? `export const revalidate = ${JSON.stringify(value)}: Start renders this route on every request and caches nothing; send Cache-Control, or cache the data, if it matters`
          : key === "dynamic" && (value === "force-static" || value === "error")
            ? `export const dynamic = ${JSON.stringify(value)}: Start renders this route on every request`
            : key === "dynamicParams" && value === false
              ? "export const dynamicParams = false: Next.js answered params outside generateStaticParams with a 404; Start renders any params, so check them in the loader"
              : key === "runtime" && value === "edge"
                ? 'export const runtime = "edge": the route runs on Nitro\'s Node server'
                : key === "fetchCache" || key === "preferredRegion" || key === "maxDuration"
                  ? `export const ${key}: Start has no counterpart; it's ignored`
                  : null;
      if (why) flags.push({ file, why });
    }
  }
  return flags;
}

/** The stand-in pages API routes call (stand-ins/pages-api.ts), by path under the stand-ins directory without extension. */
const PAGES_API_STAND_IN = "pages-api";
/** What metadata.ts (the stand-in `next` points at) adds when the app has pages API routes. */
const PAGES_API_TYPES = `export type { NextApiHandler, NextApiRequest, NextApiResponse, PageConfig } from "./${PAGES_API_STAND_IN}";\n`;

/** Why a pages API route is left out (`skipped`) or written but needs a look (`flagged`). */
type PagesApiDiagnosticCode =
  | "no-handler"
  | "not-a-handler"
  | "edge-runtime"
  | "config-not-literal"
  | "config-unsupported"
  | "unsupported-api"
  | "unsupported-segment"
  | "duplicate-route"
  | "optional-catch-all-conflict"
  | "conflicts-with-app-route";

interface PagesApiDiagnostic {
  file: string;
  line?: number;
  code: PagesApiDiagnosticCode;
  /** `skipped`: no route was written for the file. `flagged`: written, with this caveat. */
  outcome: "skipped" | "flagged";
  why: string;
}

/** A Next.js path segment as the stand-in reads it: text, or a param. */
type PagesApiSegment =
  | string
  | { param: string; kind: "dynamic" | "catchAll" | "optionalCatchAll" };

/** One pages API route to write as a server route at its URL. */
interface PagesApiPlan {
  /** The Next.js file the route calls. */
  source: string;
  /** The Next.js URL. */
  path: string;
  /** Route files, relative to the target: one, or two for an optional catch-all (`/x` and `/x/$`). */
  routes: { routeFile: string; id: string }[];
  segments: PagesApiSegment[];
  /** Whether the file exports `config`, which the route passes on (body parser options). */
  config: boolean;
}

interface PagesApiClassification {
  routes: PagesApiPlan[];
  diagnostics: PagesApiDiagnostic[];
}

/** An app router route the pages API routes must not collide with: its file, URL and route file. */
interface TakenRoute {
  source: string;
  /** The Next.js URL, `[id]` style. */
  path: string;
  routeFile: string;
}

const PAGES_API_CONFIG_KEYS = new Set(["api", "runtime", "maxDuration"]);
const PAGES_API_API_KEYS = new Set([
  "bodyParser",
  "responseLimit",
  "externalResolver",
]);

/** The app router pages and route handlers the plan writes, each with its URL and route file. */
function takenRoutes(
  routeFiles: FromStep<AppRouterFile[]>,
  plan: FromStep<Plan>,
): TakenRoute[] {
  return routeFiles
    .filter(
      (route) =>
        (route.kind === "page" || route.kind === "route") &&
        route.slot === null,
    )
    .flatMap((route) =>
      plan.routes
        .filter((planned) => planned.source === route.file)
        .map((planned) => ({
          source: route.file,
          path: route.path,
          routeFile: planned.routeFile,
        })),
    );
}

/**
 * Which pages API routes become Start server routes, where, and what to tell the user. Each
 * route keeps its URL: `pages/api/users/[id].ts` and `pages/api/users/[id]/index.ts` serve
 * `/api/users/[id]`, written as `src/routes/api/users/$id/route.ts`. Edge runtime routes, a default
 * export that isn't a function, a URL or route file another route has, and segments TanStack's
 * file routes read otherwise are left out; ignored config and uses of what only Next.js's server
 * runs are flagged on routes that are written.
 */
function planPagesApiRoutes(
  app: Pick<NextApp, "dir">,
  apiRoutes: FromStep<PagesApiRoute[]>,
  { taken = [] }: { taken?: readonly TakenRoute[] } = {},
): PagesApiClassification {
  const routesRoot = inApp(app, ROUTES_DIR);
  const apiFiles = apiRoutes as PagesApiRoute[];
  const routes: PagesApiPlan[] = [];
  const diagnostics: PagesApiDiagnostic[] = [];
  const note =
    (outcome: PagesApiDiagnostic["outcome"]) =>
    (file: string, code: PagesApiDiagnosticCode, why: string, line?: number) =>
      diagnostics.push({ file, ...(line ? { line } : {}), code, outcome, why });
  const skip = note("skipped");
  const flag = note("flagged");

  const takenShapes = new Map<string, TakenRoute>();
  for (const route of taken)
    for (const shape of urlShapes(route.path)) takenShapes.set(shape, route);
  const takenFiles = new Map(taken.map((route) => [route.routeFile, route]));
  const ours = new Map<string, string>();

  // `api/x.ts` before `api/x/index.ts`, as Next.js lists them.
  for (const file of [...apiFiles].sort((a, b) => a.file.localeCompare(b.file))) {
    if (file.handler === "none") {
      skip(
        file.file,
        "no-handler",
        "a pages API route without a default export; Next.js answers it with an error, so no route is written",
      );
      continue;
    }
    if (file.handler === "other") {
      skip(
        file.file,
        "not-a-handler",
        "the default export isn't a function; write its route by hand",
      );
      continue;
    }
    const config = file.config;
    if (config.kind === "literal") {
      const runtime = (config.value as { runtime?: unknown } | null)?.runtime;
      if (runtime === "edge" || runtime === "experimental-edge") {
        skip(
          file.file,
          "edge-runtime",
          `config.runtime "${runtime}": an edge API route takes a web Request and returns a Response; move it to a Start server route by hand`,
          config.line,
        );
        continue;
      }
      for (const why of unsupportedPagesApiConfig(config.value))
        flag(file.file, "config-unsupported", why, config.line);
    } else if (config.kind === "dynamic") {
      flag(
        file.file,
        "config-not-literal",
        "config isn't a literal, so the codemod can't check its runtime; the route passes it to the body parser as Next.js did",
        config.line,
      );
    }
    const bad = file.segments.find((segment) => !pagesApiFolder(segment));
    if (bad) {
      skip(
        file.file,
        "unsupported-segment",
        `the path segment "${bad.raw}" means something else to TanStack Router's file routes; write this route by hand`,
      );
      continue;
    }
    const shapes = urlShapes(file.path);
    const clash = shapes.map((shape) => takenShapes.get(shape)).find(Boolean);
    if (clash) {
      skip(
        file.file,
        "conflicts-with-app-route",
        `${clash.source} serves ${clash.path} too (Next.js refuses an app and a pages route at one path); this route isn't written`,
      );
      continue;
    }
    const twin = shapes.map((shape) => ours.get(shape)).find(Boolean);
    if (twin) {
      const optional = [file, apiFiles.find((f) => f.file === twin)].some((f) =>
        f?.segments.some((s) => s.kind === "optionalCatchAll"),
      );
      if (optional)
        skip(
          file.file,
          "optional-catch-all-conflict",
          `${twin} already serves ${file.path} through an optional catch-all (Next.js refuses both); this route isn't written`,
        );
      else
        skip(
          file.file,
          "duplicate-route",
          `${twin} already serves ${file.path} (Next.js refuses both); this route isn't written`,
        );
      continue;
    }
    const planned = pagesApiPlan(file, routesRoot);
    const fileClash = planned.routes
      .map((r) => takenFiles.get(r.routeFile))
      .find(Boolean);
    if (fileClash) {
      skip(
        file.file,
        "conflicts-with-app-route",
        `${fileClash.source} is written to ${fileClash.routeFile} too; this route isn't written`,
      );
      continue;
    }
    for (const shape of shapes) ours.set(shape, file.file);
    for (const use of file.nextServerOnly)
      flag(file.file, "unsupported-api", nextServerOnlyWhy(use.api), use.line);
    routes.push(planned);
  }
  return { routes, diagnostics };
}

function unsupportedPagesApiConfig(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return [
      "config isn't an object; Next.js reads config.api and config.runtime from one",
    ];
  const out: string[] = [];
  const config = value as Record<string, unknown>;
  for (const key of Object.keys(config)) {
    if (!PAGES_API_CONFIG_KEYS.has(key))
      out.push(`config.${key} has no TanStack Start equivalent and is ignored`);
  }
  if (config.maxDuration !== undefined)
    out.push(
      "config.maxDuration is a serverless platform limit; a Node server doesn't apply it",
    );
  const api = config.api as Record<string, unknown> | undefined;
  if (api !== undefined && (typeof api !== "object" || api === null))
    out.push("config.api isn't an object");
  else if (api) {
    for (const key of Object.keys(api))
      if (!PAGES_API_API_KEYS.has(key))
        out.push(
          `config.api.${key} has no TanStack Start equivalent and is ignored`,
        );
    const parser = api.bodyParser;
    if (parser !== undefined && parser !== false && parser !== true) {
      if (typeof parser !== "object" || parser === null)
        out.push("config.api.bodyParser is neither false nor { sizeLimit }");
      else
        for (const key of Object.keys(parser))
          if (key !== "sizeLimit")
            out.push(
              `config.api.bodyParser.${key} has no TanStack Start equivalent and is ignored`,
            );
    }
  }
  return out;
}

function nextServerOnlyWhy(api: string): string {
  if (api === "res.socket.server" || api === "req.socket.server")
    return `${api}: the handler runs on Node request and response objects built from a web Request, with no HTTP server or socket behind them (Socket.IO-style upgrades don't work); this call fails`;
  if (api === "res.revalidate")
    return "res.revalidate(): on-demand ISR has no TanStack Start equivalent; the call throws, and the route answers 500";
  if (api.startsWith("res."))
    return `${api}(): Next.js's preview and draft mode have no TanStack Start equivalent; the call throws, and the route answers 500`;
  return `${api}: Next.js's preview and draft mode have no TanStack Start equivalent; it reads as not in preview`;
}

/** The route folder for a pages router segment, or null when TanStack Router's file routes would read it as something else. */
function pagesApiFolder(segment: Segment): string | null {
  // The Router model refuses names its file routes would read otherwise (`foo_`): not spellable.
  try {
    return pagesApiFolderOrThrow(segment);
  } catch {
    return null;
  }
}

function pagesApiFolderOrThrow(segment: Segment): string | null {
  const { routeSegment } = router();
  switch (segment.kind) {
    case "dynamic":
      return /^[A-Za-z_][\w]*$/.test(segment.name)
        ? spelled(routeSegment.param(segment.name))
        : null;
    case "catchAll":
    case "optionalCatchAll":
      return routeSegment.splat();
    default: {
      // The pages router has no groups, slots or private folders: `(x)`, `@x` and `_x` are plain text there.
      const raw = segment.raw;
      if (
        /^[-_(@$[{]/.test(raw) ||
        /[$[\]{}()]/.test(raw) ||
        raw === "index" ||
        raw === "route" ||
        raw === "lazy"
      )
        return null;
      return spelled(routeSegment.literal(raw));
    }
  }
}

function pagesApiPlan(file: PagesApiRoute, routesRoot: string): PagesApiPlan {
  const { routeFilePath, routeIdOfFolders } = router();
  const folders = file.segments.map((segment) => pagesApiFolder(segment)!);
  const routes: PagesApiPlan["routes"] = [];
  if (file.segments.at(-1)?.kind === "optionalCatchAll") {
    // Without the segment, a sibling index route: a parent route would also be the splat route's layout.
    const parent = folders.slice(0, -1);
    routes.push({
      routeFile: routeFilePath(routesRoot, parent, "index", "ts"),
      id: routeIdOfFolders(parent, "index"),
    });
  }
  routes.push({
    routeFile: routeFilePath(routesRoot, folders, "route", "ts"),
    id: routeIdOfFolders(folders),
  });
  const segments: PagesApiSegment[] = file.segments.map((segment) =>
    segment.kind === "dynamic" ||
    segment.kind === "catchAll" ||
    segment.kind === "optionalCatchAll"
      ? { param: segment.name, kind: segment.kind }
      : segment.raw,
  );
  return {
    source: file.file,
    path: file.path,
    routes,
    segments,
    config: file.config.kind !== "none",
  };
}

/**
 * The URLs a Next.js path matches, as comparable shapes: params become `:` and catch-alls `*`, and
 * an optional catch-all gives one shape with it and one without. `/api/[id]` and `/api/[slug]` collide.
 */
function urlShapes(path: string): string[] {
  const parts = path.split("/").filter(Boolean);
  const last = parts.at(-1) ?? "";
  const shape = (list: string[]) =>
    `/${list.map((p) => (/^\[\[?\.\.\./.test(p) ? "*" : /^\[.+\]$/.test(p) ? ":" : p)).join("/")}`;
  if (/^\[\[\.\.\..+\]\]$/.test(last))
    return [shape(parts.slice(0, -1)), shape(parts)];
  return [shape(parts)];
}

/** The route file for one planned pages API route: every method reaches the handler, through the stand-in. */
function emitPagesApiRoute(
  plan: PagesApiPlan,
  route: { routeFile: string; id: string },
  standIn: string,
): string {
  const source = relativeImport(route.routeFile, plan.source);
  const options = `{ segments: ${JSON.stringify(plan.segments)}${plan.config ? ", config" : ""} }`;
  return `// Next.js served ${plan.source} at ${plan.path}. Written by the Next.js to TanStack Start codemod.
import { createFileRoute } from "${ROUTER_PACKAGE}";
import handler${plan.config ? ", { config }" : ""} from ${JSON.stringify(source)};
import { pagesApiHandler } from ${JSON.stringify(relativeImport(route.routeFile, standIn))};

${router().fileRouteStatement(route.id, [
  { note: "Every method reaches the handler, as in Next.js, which leaves 405s to it." },
  {
    name: "server",
    value: start().serverHandlersOption([
      ["ANY", `pagesApiHandler(handler, ${options})`],
    ]),
  },
])}`;
}

/** One flag per pages API route left out or written with a caveat. */
function pagesApiFlags(
  classification: FromStep<PagesApiClassification>,
): Flag[] {
  return classification.diagnostics.map(({ file, line, why }) => ({
    file,
    ...(line ? { line } : {}),
    why,
  }));
}

/** The stand-ins this package ships, by path under the stand-ins directory, without the router test helper. */
function standInTemplates(): string[] {
  return Object.keys(STAND_IN_FILES).filter(
    (path) => path !== TEST_ROUTER_FILE,
  );
}

/** A stand-in's text, by path under the stand-ins directory. */
function standInText(path: string): string {
  const text = STAND_IN_FILES[path];
  if (text === undefined)
    throw new Error(
      `${STAND_IN_TEMPLATES}/${path} isn't in stand-ins.generated.ts: run npm run embed`,
    );
  return text;
}

/** The relative imports of a stand-in, as stand-in paths: what it needs beside itself. */
function standInsNeededBy(
  path: string,
  text: string,
  all: readonly string[],
): string[] {
  const dir = path.split("/").slice(0, -1);
  const needed: string[] = [];
  for (const [, specifier] of text.matchAll(/from\s+["'](\.[^"']*)["']/g)) {
    const parts = [...dir];
    for (const part of specifier!.split("/")) {
      if (part === ".") continue;
      if (part === "..") parts.pop();
      else parts.push(part);
    }
    const base = parts.join("/");
    const found = all.find(
      (candidate) =>
        candidate.replace(/\.(d\.ts|tsx?|css)$/, "") === base ||
        candidate === base,
    );
    if (found) needed.push(found);
  }
  return needed;
}

interface StandInOptions {
  /**
   * The stand-ins to write, by path under the stand-ins directory without extension (`next/link`,
   * `metadata`), each with the stand-ins it imports. Default: all of them. A codemod that rewrote
   * every use of an API natively leaves its stand-in out.
   */
  only?: readonly string[];
  /** next/* modules nothing imports any more (`next/link`): their stand-ins are left out, unless another stand-in needs them. */
  without?: readonly string[];
  /**
   * The app has pages API routes the workflow writes as server routes: `pages-api.ts` is written,
   * and `metadata.ts` (what `next` points at) gives its `NextApiRequest` and friends. Without them
   * neither is, since the adapter imports srvx and Node's types.
   */
  pagesApi?: boolean;
  rootParams?: FromStep<RootParamsPlan> | null;
}

/**
 * The stand-in modules under `src/start/` that keep next/* imports, metadata, server actions and
 * the request pipeline working on Start, with one loader per Google font the app imports and
 * fonts.css for the classes its font calls hand back.
 */
function standInModules(
  app: NextApp,
  fontScan: FromStep<Pick<FontScan, "calls" | "googleExports">>,
  options: StandInOptions = {},
): Written {
  const fonts = fontScan as Pick<FontScan, "calls" | "googleExports">;
  const all: Record<string, string> = Object.fromEntries(
    standInTemplates().map((path) => [path, standInText(path)]),
  );
  all["next/font-google.ts"] = googleFontsModule(fonts.googleExports);
  if (options.rootParams) {
    all[`${ROOT_PARAMS_MODULE}.ts`] += options.rootParams.names.map(name =>
      `\nexport function ${name}(): Promise<string> { return readRootParam(${JSON.stringify(name)}); }\n`,
    ).join("");
  } else delete all[`${ROOT_PARAMS_MODULE}.ts`];
  if (options.pagesApi) all["metadata.ts"] += PAGES_API_TYPES;
  else delete all[`${PAGES_API_STAND_IN}.ts`];
  const paths = Object.keys(all);
  let wanted = paths;
  const withoutExtension = (path: string) => path.replace(/\.(d\.ts|tsx?)$/, "");
  const only =
    options.only ??
    (options.without?.length
      ? paths
          .map(withoutExtension)
          .filter((name) => !options.without!.includes(name))
      : undefined);
  if (only) {
    const names = new Set(only);
    const queue = paths.filter((path) =>
      names.has(path.replace(/\.(d\.ts|tsx?)$/, "")),
    );
    const kept = new Set<string>();
    while (queue.length) {
      const path = queue.pop()!;
      if (kept.has(path)) continue;
      kept.add(path);
      queue.push(...standInsNeededBy(path, all[path]!, paths));
    }
    wanted = paths.filter((path) => kept.has(path));
  }
  const changes: CommitChange[] = [];
  const written: string[] = [];
  for (const path of wanted) {
    // The app's own list of origins: written once, empty, and never again (a rerun keeps what the app put there).
    if (path === `${ALLOWED_ORIGINS_MODULE}.ts` && files.exists(inApp(app, `${STAND_INS_DIR}/${path}`))) continue;
    written.push(inApp(app, `${STAND_INS_DIR}/${path}`));
    changes.push(
      createFile(inApp(app, `${STAND_INS_DIR}/${path}`), all[path]!),
    );
  }
  if (fonts.calls.length) {
    written.push(fontsCssFileOf(app));
    changes.push(
      createFile(
        fontsCssFileOf(app),
        fontsCss(fonts.calls, fontsCssFileOf(app)),
      ),
    );
  }
  return { changes, written };
}

/** What `appCode` found in the modules it rewrote, relative to the app. */
interface AppCode {
  /** Modules whose server actions became server functions. */
  readonly actionModules: readonly string[];
  /** Repository paths exclusively owned by the action or instrumentation writer. */
  readonly wholeFileWrites: readonly string[];
  /** Existing app sources whose filenames Start would treat as client-only. */
  readonly clientReferenceFiles: readonly string[];
  /** Call sites of next/link and next/navigation: how many use TanStack Router's own API now. */
  readonly navigation: NavigationReport;
  readonly navigationJsxFallback: readonly Flag[];
  /** Of next/link and next/navigation, the ones some module of the app still imports. */
  readonly standInsKept: readonly string[];
  /** Imports and server-action shapes the migration could not fully convert. */
  readonly flagged: readonly Flag[];
}

interface AppCodeFacts {
  /** The app's own modules: the Next.js model's `sourceFiles()`. */
  sources: readonly string[];
  jsWithJsx: readonly Flag[];
  /** The Next.js model's `instrumentationFile()`. */
  instrumentationFile: string | null;
}

/** Next parses JSX in .js/.mjs/.cjs; Vite needs a transform for those sources. */
function jsFilesWithJsx(sources: readonly string[]): Flag[] {
  return sources.flatMap(file => {
    if (!/\.[cm]?js$/.test(file)) return [];
    const text = files.read(file);
    if (!/<[A-Za-z>]/.test(text)) return [];
    const jsx = parse({ text, path: file, language: "tsx" }).root().find({
      rule: { any: [{ kind: "jsx_element" }, { kind: "jsx_self_closing_element" }] },
    });
    return jsx ? [{
      file,
      line: jsx.range().start.line + 1,
      why: "Vite's dependency scan can reject JSX in JavaScript's non-JSX extensions; rename JSX modules to .jsx and update their imports if dev prebundling fails",
    }] : [];
  });
}

/** CLI 2.2.1's references parser rejects JSX in .mjs; probe it rather than
 * disabling navigation on future engines that parse exactly the same source. */
function navigationJsxFallback(candidates: readonly Flag[]): Flag[] {
  try {
    for (const { file } of candidates) {
      const root = parse({ text: files.read(file), path: file, language: "tsx" }).root();
      const name = root.find({ rule: { kind: "identifier" } });
      if (name) usesOf(name);
    }
  } catch (error) {
    if (!String(error).includes("Unexpected JSX expression")) throw error;
    return candidates.map(flag => ({
      ...flag,
      why: `this CLI's semantic parser rejected JSX in a JavaScript extension; navigation stand-ins are kept. ${flag.why}`,
    }));
  }
  return [];
}

/** Next's default image import is an object; Vite's is a URL string. */
function staticImagePropertyFlags(literal: SgNode, file: string, semanticUnavailable: boolean): Flag[] {
  if (!/\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)["']$/i.test(literal.text())) return [];
  const statement = literal.parent();
  if (statement?.kind() !== "import_statement" || /^import\s+type\b/.test(statement.text())) return [];
  const clause = statement.children().find(child => child.kind() === "import_clause");
  const binding = clause?.children().find(child => child.kind() === "identifier") ??
    clause?.findAll({ rule: { kind: "import_specifier" } }).flatMap(specifier =>
      specifier.field("name")?.text() === "default" ? [specifier.field("alias")] : [],
    )[0];
  if (!binding) return [];
  const properties = new Set(["src", "width", "height", "blurDataURL"]);
  // An older CLI with the JSX-in-JS parser failure can't prove the binding.
  // Report possible reads in that case rather than silently hiding the gap.
  const uses = semanticUnavailable
    ? statement.getRoot().root().findAll({ rule: { kind: "identifier" } }).filter(node => node.text() === binding.text())
    : usesOf(binding);
  return uses.flatMap(use => {
    const access = use.parent();
    if (access?.field("object")?.id() !== use.id()) return [];
    const key = access.field("property")?.text() ??
      access.field("index")?.text().match(/^["'](\w+)["']$/)?.[1];
    if (!key || !properties.has(key)) return [];
    return [{
      file,
      line: access.range().start.line + 1,
      why: `${semanticUnavailable ? "possible " : ""}static image property read (${binding.text()}.${key}): Vite imports a URL string, not Next.js's image object. Use the URL directly or provide the image metadata explicitly`,
    }];
  });
}

const CLIENT_HOOKS: Readonly<Record<string, readonly string[]>> = {
  "next/navigation": [
    "useRouter", "usePathname", "useSearchParams", "useParams",
    "useSelectedLayoutSegment", "useSelectedLayoutSegments", "useServerInsertedHTML",
  ],
  "next/web-vitals": ["useReportWebVitals"],
};

function typeOnlySpecifier(node: SgNode): boolean {
  return /^(?:(?:import|export)\s+)?type\s+(?!as\b)/.test(node.text());
}

/** Find hooks on the App Router's server side of the client boundary. Lack of a
 * directive alone doesn't make a helper a Server Component: an unmarked helper
 * reached only from client entries belongs to the client graph. */
function serverClientHookFlags(
  source: ReadonlyMap<string, string>,
  routes: readonly Pick<PlannedRoute, "kind" | "source" | "pending" | "error" | "notFound">[],
  semanticUnavailable: boolean,
): Flag[] {
  const flagged = new Map<string, Flag[]>();
  const ast = (path: string) => {
    const text = source.get(path);
    return text === undefined ? undefined : parse({ text, path, language: "tsx" }).root();
  };
  for (const [file, text] of source) {
    if (!/\bnext\/(?:navigation|web-vitals)\b/.test(text)) continue;
    const root = ast(file);
    if (!root || directiveOf(root)?.value === "use client") continue;
    for (const literal of specifierStrings(root)) {
      const specifier = literal.text().slice(1, -1).replace(/\.js$/, "");
      const hooks = CLIENT_HOOKS[specifier];
      const statement = literal.parent();
      if (!hooks || !statement || !["import_statement", "export_statement"].includes(statement.kind()) ||
          typeOnlySpecifier(statement)) continue;
      const report = (name: string, at: SgNode) => {
        if (!hooks.includes(name)) return;
        const line = at.range().start.line + 1;
        const entries = flagged.get(file) ?? [];
        const why = `${specifier}'s ${name} needs a Client Component; Next rejects this at build time`;
        if (!entries.some(entry => entry.line === line && entry.why === why)) entries.push({ file, line, why });
        flagged.set(file, entries);
      };
      for (const binding of statement.findAll({ rule: { any: [{ kind: "import_specifier" }, { kind: "export_specifier" }] } })) {
        if (!typeOnlySpecifier(binding)) report(binding.field("name")?.text() ?? "", binding);
      }
      const namespace = statement.find({ rule: { kind: "namespace_import" } })
        ?.find({ rule: { kind: "identifier" } });
      if (namespace && !semanticUnavailable) {
        for (const use of usesOf(namespace)) {
          const access = use.parent();
          if (access?.field("object")?.id() !== use.id()) continue;
          report(access.field("property")?.text() ?? access.field("index")?.text().match(/^["'](\w+)["']$/)?.[1] ?? "", use);
        }
      }
    }
  }
  if (flagged.size === 0) return [];
  const pending = routes.filter(route => route.kind !== "handler")
    .flatMap(route => [route.source, route.pending, route.error, route.notFound].filter((path): path is string => !!path));
  const reached = new Set<string>();
  const result: Flag[] = [];
  while (pending.length && flagged.size) {
    const path = pending.pop();
    if (!path || reached.has(path)) continue;
    reached.add(path);
    const root = ast(path);
    if (!root || directiveOf(root)?.value === "use client") continue;
    result.push(...(flagged.get(path) ?? []));
    flagged.delete(path);
    if (flagged.size === 0) break;
    let resolved: Map<string, string> | undefined;
    for (const literal of specifierStrings(root)) {
      const parent = literal.parent();
      const statement = parent?.kind() === "arguments" ? parent.parent() : parent;
      if (!statement || typeOnlySpecifier(statement) ||
          !/^(?:import_statement|export_statement|call_expression)$/.test(statement.kind())) continue;
      if (statement.kind() === "call_expression" && !/^(import|require)$/.test(statement.field("function")?.text() ?? "")) continue;
      const bindings = statement.findAll({ rule: { any: [{ kind: "import_specifier" }, { kind: "export_specifier" }] } });
      if (bindings.length && bindings.every(typeOnlySpecifier) &&
          !statement.find({ rule: { kind: "import_clause" } })?.children().some(n => n.kind() === "identifier")) continue;
      const specifier = literal.text().slice(1, -1);
      if (NOT_A_MODULE.test(specifier) || /^(next|react|react-dom)(\/|$)/.test(specifier)) continue;
      const relative = specifier.startsWith(".") ? resolveFrom(path, specifier) : undefined;
      const local = relative && MODULE_ENDINGS.map(ending => relative + ending).find(candidate => source.has(candidate));
      if (local) {
        pending.push(local);
      } else if (!semanticUnavailable) {
        // Resolve aliases and extension substitutions with the same semantic
        // imports used by test-load analysis. Only walk files owned by this app.
        if (!resolved) {
          const target = fileOf(root).slice(0, -path.length);
          resolved = new Map((symbols("tsx").imports.get(root) ?? []).flatMap(({ specifier, node }) => {
            const filename = fileOf(node);
            return filename.startsWith(target) ? [[specifier, filename.slice(target.length)] as const] : [];
          }));
        }
        const nextFile = resolved.get(specifier);
        if (nextFile && source.has(nextFile)) pending.push(nextFile);
      }
    }
  }
  return result.sort((a, b) => a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0) || a.why.localeCompare(b.why));
}

/**
 * The app's own modules, rewritten: next/* imports point at the stand-ins, a `"use server"`
 * module's exports become server functions that keep their call signature, React's `cache`
 * becomes the per-request cache, bare-specifier worker URLs become Vite worker imports, and
 * instrumentation.ts stays a normal module for the generated Nitro startup plugin. `except` names modules another writer rewrites in
 * full: the root layout (`fileRoutes`) and the router tests (`routerTests`).
 */
function appCode(
  app: NextApp,
  plan: {
    readonly routes: readonly Pick<
      PlannedRoute,
      "kind" | "id" | "routeFile" | "source" | "pending" | "error" | "notFound"
    >[];
  },
  inventory: FromStep<AppCodeFacts>,
  options: {
    except?: readonly (string | null)[];
    routerDiagnosticFiles?: readonly string[];
    testLoads?: FromStep<TestLoads>;
  } = {},
): Written & AppCode {
  const jsxFallback = options.testLoads ? navigationJsxFallback(inventory.jsWithJsx) : [];
  const navigationFacts: NavigationFacts | undefined = !jsxFallback.length && options.testLoads ? {
    pages: pagePaths(plan),
    mockedNavigation: new Set(options.testLoads.mockedNavigation),
    mockedLink: new Set(options.testLoads.mockedLink),
    loadedByTests: new Set(options.testLoads.loadedByTests),
  } : undefined;
  const navigation = emptyNavigationReport();
  const standInsKept = new Set<string>();
  const routeModules = new Set(
    plan.routes.flatMap((route) =>
      [route.source, route.pending, route.error, route.notFound].filter(
        (f): f is string => Boolean(f),
      ),
    ),
  );
  const standInsDir = inApp(app, STAND_INS_DIR);
  const skipped = new Set(options.except ?? []);
  const routerDiagnosticFiles = new Set(options.routerDiagnosticFiles ?? []);
  const actionModules: string[] = [];
  // Next doesn't assign semantics to *.client.* filenames. Exempt every owned
  // match from Start's filename rule, including indirectly imported modules.
  const clientReferenceFiles = inventory.sources.filter((path) => /\.client\.[^/]+$/.test(path))
    .map((path) => fromApp(app, path)).sort();
  const changes: CommitChange[] = [];
  const written: string[] = [];
  const wholeFileWrites: string[] = [];
  const source = new Map(inventory.sources.map(path => [path, files.read(path)]));
  const clientHookFlags = serverClientHookFlags(source, plan.routes, jsxFallback.length > 0);
  const badHookFiles = new Set(clientHookFlags.map(({ file }) => file));
  const flagged: Flag[] = [...(jsxFallback.length ? jsxFallback : inventory.jsWithJsx), ...clientHookFlags];
  for (const path of inventory.sources) {
    if (skipped.has(path)) {
      const text = source.get(path) ?? "";
      for (const specifier of [LINK_MODULE, NAVIGATION_MODULE])
        if (new RegExp(`["']${specifier}["']`).test(text))
          standInsKept.add(specifier);
      continue;
    }
    const root = parse({
      text: source.get(path) ?? "",
      path,
      language: "tsx",
    }).root();
    for (const tag of root.findAll({ rule: { kind: "jsx_opening_element" } })) {
      if (tag.field("name")?.text() === "style" && tag.children().some(attribute =>
        attribute.kind() === "jsx_attribute" && attribute.child(0)?.text() === "jsx"
      )) flagged.push({
        file: path,
        line: tag.range().start.line + 1,
        why: "styled-jsx style scoping is not converted; move these styles to a CSS Module or a stylesheet before removing the jsx attribute",
      });
    }
    for (const literal of specifierStrings(root)) {
      const specifier = literal.text().slice(1, -1);
      flagged.push(...staticImagePropertyFlags(literal, path, jsxFallback.length > 0));
      const unqualified = specifier.replace(/\.js$/, "");
      if (!navigationFacts && [LINK_MODULE, NAVIGATION_MODULE].includes(unqualified))
        standInsKept.add(unqualified);
      const statement = literal.parent();
      if (unqualified === "next/image" && statement?.kind() === "import_statement" &&
          statement.findAll({ rule: { kind: "import_specifier" } })
            .some(binding => binding.field("name")?.text() === "StaticImageData")) {
        flagged.push({
          file: path,
          line: literal.range().start.line + 1,
          why: "Vite static image imports are URLs, not StaticImageData objects; update app types or provide image dimensions explicitly",
        });
      }
      if (/^next\/server(?:\.js)?$/.test(specifier) && statement?.kind() === "import_statement") {
        const after = statement.findAll({ rule: { kind: "import_specifier" } })
          .find((binding) => binding.field("name")?.text() === "after");
        if (after) flagged.push({
          file: path,
          line: after.range().start.line + 1,
          why: "next/server after() work is scheduled asynchronously but is not tied to response completion or the deployment's request lifetime; move work that needs that guarantee to the deployment's background-task API or a durable job",
        });
      }
      if (/^next\/navigation(?:\.js)?$/.test(specifier) && statement?.kind() === "import_statement") {
        const insertion = statement.findAll({ rule: { kind: "import_specifier" } })
          .find((binding) => binding.field("name")?.text() === "useServerInsertedHTML");
        if (insertion && !clientHookFlags.some(flag => flag.file === path && flag.line === insertion.range().start.line + 1 && flag.why.includes("useServerInsertedHTML"))) flagged.push({
          file: path,
          line: insertion.range().start.line + 1,
          why: "useServerInsertedHTML is inert in Start; move important scripts or styles to the root document",
        });
      }
      if (!specifier.startsWith("next/") || MODULE_MAP[specifier.replace(/\.js$/, "")] || compatibleTypeImport(literal))
        continue;
      if (routerDiagnosticFiles.has(path) && (ROUTER_MODULE.test(specifier) || HOOKS_MODULE.test(specifier)))
        continue; // The router test's precise diagnostic already explains this import.
      if (/^next\/jest(?:\.js)?$/.test(specifier) && isAppJestConfig(fromApp(app, path)))
        continue; // Test setup either rewrites this wrapper or gives a specific diagnostic.
      flagged.push({
        file: path,
        line: literal.range().start.line + 1,
        why: `${specifier} has no Start stand-in and still resolves to Next.js; replace this import before removing Next.js`,
      });
    }
    const isInstrumentation = path === inventory.instrumentationFile;
    if (isInstrumentation) flagged.push(...instrumentationConditionFlags(root, path));
    // A barrel that re-exports next/link or next/navigation: what reaches it isn't followed, so its
    // call sites stay on the stand-in the re-export now points at. Counted, so the summary shows them.
    for (const statement of root.findAll({ rule: { kind: "export_statement" } })) {
      const source = statement.field("source")?.text().slice(1, -1).replace(/\.js$/, "");
      if (source !== LINK_MODULE && source !== NAVIGATION_MODULE) continue;
      const names = statement.findAll({ rule: { kind: "export_specifier" } }).length || 1;
      const why = `re-exported from ${source} by ${fromApp(app, path)}: uses through it keep the stand-in`;
      navigation.kept[why] = (navigation.kept[why] ?? 0) + names;
      standInsKept.add(source);
    }
    const client = directiveOf(root)?.value === "use client";
    // next/dynamic with ssr: false in a Server Component: Next.js fails the build; the stand-in renders it
    // on the server there, so it is flagged.
    if (!client && root.text().includes("next/dynamic"))
      for (const call of dynamicWithoutSsr(root))
        flagged.push({
          file: path,
          line: call.range().start.line + 1,
          why: "next/dynamic with ssr: false in a Server Component: Next.js refuses it at build time; Start renders the component on the server here. Move the dynamic() call into a Client Component (\"use client\") to keep it browser-only",
        });
    if (root.text().includes("use server"))
      for (const action of next().findServerActions(root))
        if (action.declared === "inline")
          flagged.push({
            file: path,
            line: action.node.range().start.line + 1,
            why: `inline server action${action.name ? ` ${action.name}` : ""} doesn't run on the migrated app: with JavaScript the browser throws "Unsupported Flight action reference", and a form posted without JavaScript gets the page back without running it. Move it to a "use server" module (export it there and import it here), which becomes a server function; a value it closes over becomes an argument, which a client can change, so check it (and the session) inside the function`,
          });
    const { edits, actionModule, implementation, flags, native } = moduleEdits(
      root,
      path,
      standInsDir,
      {
        isRouteModule: routeModules.has(path),
        isInstrumentation,
        navigation: badHookFiles.has(path) ? undefined : navigationFacts,
      },
    );
    if (native) {
      addNavigationReport(navigation, native.report);
      if (native.keeps.link) standInsKept.add(LINK_MODULE);
      if (native.keeps.navigation) standInsKept.add(NAVIGATION_MODULE);
    }
    if (badHookFiles.has(path)) {
      // Don't convert an invalid hook into a different hook that loses the
      // original stand-in's named RSC diagnostic.
      for (const pathImport of specifierStrings(root)) {
        const name = pathImport.text().slice(1, -1).replace(/\.js$/, "");
        if (name === LINK_MODULE || name === NAVIGATION_MODULE) standInsKept.add(name);
      }
    }
    if (flags) flagged.push(...flags);
    if (actionModule) actionModules.push(fromApp(app, actionModule));
    if (implementation) {
      changes.push(createFile(implementation.path, implementation.text));
      written.push(implementation.path);
      wholeFileWrites.push(implementation.path);
    }
    if (!edits.length) continue;
    changes.push(...edits);
    written.push(path);
    if (implementation || isInstrumentation) wholeFileWrites.push(path);
  }
  return {
    changes,
    written,
    wholeFileWrites,
    actionModules,
    clientReferenceFiles,
    navigation,
    navigationJsxFallback: jsxFallback,
    standInsKept: [...standInsKept].sort(),
    flagged,
  };
}

/**
 * Component tests that mount Next.js's private router contexts, rendered under a TanStack Router
 * at the same URL instead, with their next/* imports pointed at the stand-ins. Ones the model
 * can't follow are flagged and left to `appCode`.
 */
function routerTests(
  app: NextApp,
  inventory: FromStep<Pick<AppCodeFacts, "sources">>,
): Written & { routerTests: string[]; flagged: Flag[] } {
  const helper = inApp(app, `${STAND_INS_DIR}/${TEST_ROUTER_FILE}`);
  const standInsDir = inApp(app, STAND_INS_DIR);
  const changes: CommitChange[] = [];
  const tests: string[] = [];
  const flagged: Flag[] = [];
  for (const path of inventory.sources) {
    const text = files.read(path);
    if (!ROUTER_CONTEXT_IMPORT.test(text)) continue;
    const migrated = migrateRouterTest(
      path,
      text,
      relativeImport(path, helper),
    );
    if (!migrated) continue;
    flagged.push(...migrated.flagged);
    if (migrated.text === undefined) continue;
    const converted = parse({
      text: migrated.text,
      path,
      language: "tsx",
    }).root();
    const pointed = converted.commitEdits(
      moduleEdits(converted, path, standInsDir, {
        isRouteModule: false,
        isInstrumentation: false,
      }).edits,
    );
    changes.push(
      replace(parse({ text, path, language: "tsx" }).root(), pointed),
    );
    tests.push(path);
  }
  if (tests.length)
    changes.push(
      createFile(helper, standInText(TEST_ROUTER_FILE)),
    );
  return {
    changes,
    written: tests.length ? [...tests, helper] : [],
    routerTests: tests,
    flagged,
  };
}

/** What `buildSetup` read from next.config and the app, for the writers after it. */
interface BuildSetup {
  facts: ConfigFacts;
  dropped: { key: string; why: string }[];
  unknown: string[];
  inlinedFiles: string[];
  flagged: Flag[];
}

/** What the Next.js model read for the build: `nextConfig()`, `proxyFile()`, `postcssTailwind()`, `tracedAssetReads()`, `serverExternalPackages()` and `fonts()`. */
interface BuildFacts {
  config: ReadConfig | null;
  /** next.config the Next.js model can't read without running it: it stays, flagged. */
  configUnreadable?: { file: string; why: string } | null;
  jsWithJsx: readonly Flag[];
  /** Whether the app imports next/web-vitals. */
  webVitals?: boolean;
  /** Whether the app's package.json says `"type": "module"`. */
  esModules: boolean;
  proxyFile: string | null;
  instrumentationFile: string | null;
  tailwind: string | null;
  assetReads: { inlined: InlinedRead[]; flagged: Flag[]; runtimeFlags: Flag[]; runtimePackages: string[]; runtimeAssets: RuntimeAssetRead[] };
  serverExternals: string[];
  serverFileAssetPackages: string[];
  packagesImportingNext: string[];
  fonts: Pick<FontScan, "calls">;
}

function standInAliases(
  without: readonly string[] = [],
): Record<string, string> {
  const templates = standInTemplates();
  const aliases: Record<string, string> = {};
  for (const [specifier, target] of Object.entries(MODULE_MAP)) {
    if ("support" in target && !without.includes(specifier))
      aliases[specifier] =
        `${STAND_INS_DIR}/${templates.find((p) => p.replace(/\.tsx?$/, "") === target.support)}`;
  }
  return aliases;
}

/**
 * next.config as app.config.ts (what still runs per request) and vite.config.ts (the build), with
 * Start's server and router entries. `code` is what `appCode` returned.
 */
interface RouteFileFacts {
  kind: string;
  file: string;
  path: string;
  routesDir: string;
  router?: string;
}

const IMPORT_SPECIFIERS =
  /(?:import|export)\s[^'"`;]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g;

/** `a/b/../c` -> `a/c`, with `/` separators. */
function normalizePath(path: string): string {
  const out: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

/**
 * The Next.js pages whose module graph includes each server action module (app-relative paths), read from
 * the app's own files: a page with its layouts, templates and boundaries, through every relative or
 * tsconfig `paths` import, Client Components included. Only for the flag below; the build derives the map
 * the server checks (src/start/server-function-pages.ts) from Vite's module graph.
 */
function serverFunctionPages(
  app: NextApp,
  sources: readonly string[],
  routeFiles: readonly RouteFileFacts[],
  actionModules: readonly string[],
  tsconfigPaths: Readonly<Record<string, readonly string[]>>,
): Record<string, string[]> {
  if (!actionModules.length) return {};
  const known = new Set(sources);
  const appDir = app.dir === "." ? "" : app.dir;
  const resolveFile = (base: string): string | null => {
    const stem = base.replace(/\.(m|c)?js$/, "");
    for (const candidate of [base, stem].flatMap((b) => ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js", "/index.jsx"].map((ext) => b + ext)))
      if (known.has(candidate)) return candidate;
    return null;
  };
  const resolveSpecifier = (from: string, specifier: string): string | null => {
    if (specifier.startsWith(".")) return resolveFile(normalizePath(`${from.split("/").slice(0, -1).join("/")}/${specifier}`));
    for (const [pattern, targets] of Object.entries(tsconfigPaths)) {
      const star = pattern.endsWith("*");
      const prefix = star ? pattern.slice(0, -1) : pattern;
      if (star ? !specifier.startsWith(prefix) : specifier !== pattern) continue;
      for (const target of targets) {
        const found = resolveFile(normalizePath(`${appDir}/${star ? target.replace("*", specifier.slice(prefix.length)) : target}`));
        if (found) return found;
      }
    }
    return null;
  };
  const edges = new Map<string, string[]>();
  const importsOf = (file: string): string[] => {
    let out = edges.get(file);
    if (out) return out;
    out = [];
    let text = "";
    try {
      text = files.read(file);
    } catch {
      text = "";
    }
    for (const match of text.matchAll(IMPORT_SPECIFIERS)) {
      const specifier = match[1] ?? match[2] ?? match[3] ?? match[4];
      const found = specifier ? resolveSpecifier(file, specifier) : null;
      if (found) out.push(found);
    }
    edges.set(file, out);
    return out;
  };
  const actions = new Map(actionModules.map((module) => [inApp(app, module), module]));
  const dirOf = (file: string) => file.split("/").slice(0, -1).join("/");
  const boundaries = routeFiles.filter((r) => r.router !== "pages" && ["layout", "template", "loading", "error", "not-found", "global-error", "forbidden", "unauthorized"].includes(r.kind));
  const out: Record<string, Set<string>> = {};
  for (const page of routeFiles.filter((r) => r.router !== "pages" && r.kind === "page")) {
    const dir = dirOf(page.file);
    const roots = [page.file, ...boundaries.filter((b) => b.routesDir === page.routesDir && (dir === dirOf(b.file) || dir.startsWith(`${dirOf(b.file)}/`))).map((b) => b.file)];
    const seen = new Set<string>();
    const queue = [...roots];
    while (queue.length) {
      const file = queue.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      const action = actions.get(file);
      if (action) (out[action] ??= new Set()).add(page.path);
      queue.push(...importsOf(file));
    }
  }
  return Object.fromEntries(Object.entries(out).map(([module, pages]) => [module, [...pages].sort()]));
}

/**
 * Action modules several pages include, when proxy.ts answers by path (a redirect, a 401/403, a rewrite
 * on a pathname or matcher): those rules protect an action only as much as the least protected page
 * that includes it, as in Next.js.
 */
function sharedActionFlags(proxyText: string | null, pages: Record<string, string[]>): Flag[] {
  if (!proxyText || !/pathname|matcher/.test(proxyText) || !/redirect\(|rewrite\(|status:\s*40[13]/.test(proxyText)) return [];
  return Object.entries(pages)
    .filter(([, paths]) => paths.length > 1)
    .map(([file, paths]) => ({
      file,
      why: `server actions here are part of ${paths.length} pages (${paths.join(", ")}); proxy.ts's path rules apply to them per page, as in Next.js, so they run for whichever of those pages passes: check the session inside the action, as Next.js's docs advise`,
    }));
}

/** The next/dynamic calls in this module that pass `ssr: false` in their options object. */
function dynamicWithoutSsr(root: SgNode): SgNode[] {
  const local = root.findAll({ rule: { kind: "import_statement" } })
    .filter((statement) => /^["']next\/dynamic(?:\.js)?["']$/.test(statement.field("source")?.text() ?? ""))
    .map((statement) => statement.children().find((c) => c.kind() === "import_clause")?.children().find((c) => c.kind() === "identifier")?.text())
    .find(Boolean);
  if (!local) return [];
  return root.findAll({ rule: { kind: "call_expression" } }).filter((call) => {
    if (call.field("function")?.text() !== local) return false;
    const options = call.field("arguments")?.children().filter((c) => c.isNamed())[1];
    return options?.kind() === "object" && options.children().some((pair) =>
      pair.kind() === "pair" && pair.field("key")?.text().replace(/["']/g, "") === "ssr" && pair.field("value")?.text() === "false");
  });
}

function buildSetup(
  app: NextApp,
  code: AppCode,
  inventory: FromStep<BuildFacts>,
  unusedStandIns: readonly string[] = [],
  routeFiles: readonly { kind: string; path: string }[] = [],
  rscHandlers: readonly string[] = [],
  tsconfigPaths: Readonly<Record<string, readonly string[]>> = {},
): Written & BuildSetup {
  const { instrumentationFile } = inventory;
  const at = (path: string) => inApp(app, path);
  const aliases = standInAliases(unusedStandIns);
  const packageAliases = Object.fromEntries(
    Object.entries(MODULE_MAP).flatMap(([specifier, target]) =>
      "module" in target ? [[specifier, target.module]] : [],
    ),
  );
  const changes: CommitChange[] = [];
  const written: string[] = [];
  let facts: ConfigFacts = {
    lingui: false,
    reactCompiler: false,
    workflow: false,
    dropped: [],
    unknown: [],
  };
  let buildStatements: string[] = [];
  let buildImports: string[] = [];
  let runtimeConfig = "./app.config";
  const config = inventory.config;
  if (config) {
    const configRoot = parse({
      text: files.read(config.file),
      path: config.file,
    }).root();
    const object = configRoot
      .findAll({ rule: { kind: "object" } })
      .find(
        (node) =>
          node.range().start.index === config.start &&
          node.range().end.index === config.end,
      );
    if (!object)
      throw new Error(
        `${config.file}: no object at ${config.start}..${config.end}; pass the Next.js model's nextConfig(app)`,
      );
    const migrated = migrateNextConfig(
      configRoot,
      object,
      config.members,
      [...config.wrappers],
      `./${STAND_INS_DIR}/next/request`,
      true,
      app.inheritedConfigFile ? { from: config.file, to: at("app.config.ts") } : undefined,
    );
    facts = migrated.facts;
    const computedTargets: { file: string; line: number; why: string }[] = [];
    const allowedOrigins = allowedOriginsFlag(configRoot, config.file, (path) => (files.exists(path) ? files.read(path) : null), computedTargets);
    computedTargets.push(...fallbackRewriteFlags(configRoot, config.file), ...serverPhaseFlags(configRoot, config.file), ...paramHeaderKeyFlags(configRoot, config.file));
    facts.computedTargets = computedTargets;
    facts.commonJsOnly = commonJsOnlyUses(configRoot);
    facts.esmOnlyRequires = esmOnlyRequires(migrated.appConfig, app.dir);
    if (allowedOrigins) facts.unreadableServerActions = allowedOrigins;
    buildStatements = migrated.buildStatements;
    buildImports = migrated.buildImports;
    if (config.file === app.configFile) changes.push(deleteFile(config.file));
    changes.push(createFile(at("app.config.ts"), migrated.appConfig));
    if (migrated.hasBuildWrapper) {
      const path = at("app.runtime.config.ts");
      if (files.exists(path))
        throw new Error(`${path} already exists; move it before migrating the app`);
      runtimeConfig = "./app.runtime.config";
      changes.push(createFile(path, migrateNextConfig(
        configRoot, object, config.members, [...config.wrappers], `./${STAND_INS_DIR}/next/request`, false,
        app.inheritedConfigFile ? { from: config.file, to: path } : undefined,
      ).appConfig));
      written.push(path);
    }
  } else {
    changes.push(
      createFile(
        at("app.config.ts"),
        `import type { NextConfig } from "./${STAND_INS_DIR}/next/request";\n\nexport default {} satisfies NextConfig;\n`,
      ),
    );
    // A next.config the Next.js model couldn't read as an object (one built in a local and changed, say): its
    // options aren't carried, so say so, with the keys its object literals show.
    const unread = app.configFile;
    if (unread) {
      const unreadRoot = parse({ text: files.read(unread), path: unread }).root();
      const keys = [...new Set(unreadRoot.findAll({ rule: { kind: "pair" } }).filter((pair) => pair.parent()?.parent()?.kind() !== "pair").map((pair) => decodedKey(pair)).filter((key): key is string => key !== null))];
      facts.unreadConfig = {
        file: unread,
        line: 1,
        why: `the migration couldn't read this config's options (it isn't an object literal it can follow), so app.config.ts starts empty${keys.length ? `: set ${keys.join(", ")} there by hand if the app needs them` : ""}`,
      };
      const allowed = allowedOriginsFlag(unreadRoot, unread, (path) => (files.exists(path) ? files.read(path) : null));
      if (allowed) facts.unreadAllowedOrigins = { file: unread, ...allowed };
      // What to know when carrying the options by hand.
      facts.computedTargets = [...fallbackRewriteFlags(unreadRoot, unread), ...serverPhaseFlags(unreadRoot, unread), ...paramHeaderKeyFlags(unreadRoot, unread)];
    }
  }
  written.push(at("app.config.ts"));
  const usesLingui = Boolean(
    dependencies()
      .package(app.dir)
      ?.declaration("@lingui/core", { kinds: "prod" }),
  );
  const viteConfig = at(inventory.esModules ? "vite.config.ts" : "vite.config.mts");
  facts = {
    ...facts,
    lingui:
      (usesLingui && files.exists(at("lingui.config.js"))) || facts.lingui,
    tailwind: inventory.tailwind,
    jsxInJs: inventory.jsWithJsx.length > 0,
    webVitals: inventory.webVitals ?? false,
    proxyAssets: Boolean(inventory.proxyFile),
    // Next.js's MDX provider is mdx-components at the app's root or in src/.
    mdx: facts.mdx ? {
      ...facts.mdx,
      provider:
        ["", "src/"].flatMap((dir) => ["tsx", "ts", "jsx", "js"].map((ext) => `${dir}mdx-components.${ext}`)).find((file) => files.exists(at(file))) ?? null,
    } : null,
  };
  const routeInventory = inventory as unknown as { sources?: readonly string[]; routeFiles?: readonly RouteFileFacts[] };
  const actionPages = serverFunctionPages(app, routeInventory.sources ?? [], routeInventory.routeFiles ?? [], code.actionModules, tsconfigPaths);
  const assets = inventory.assetReads;
  facts.runtimeFiles = Boolean(assets.runtimeAssets.length || facts.runtimeFiles);
  const fromConfig = (path: string) => relativePath(viteConfig, path);
  const geistFonts = inventory.fonts.calls.some((call) => call.kind === "geist");
  const proxyFile = inventory.proxyFile;
  const rscRequestEntry = proxyFile || rscHandlers.length ? `${STAND_INS_DIR}/rsc-requests.ts` : null;
  if (rscRequestEntry) {
    const entry = at(rscRequestEntry);
    changes.push(createFile(entry, rscRequestsText(entry, rscHandlers, proxyFile ? at(proxyFile) : null)));
    written.push(entry);
  }
  const boundary = proxyFile ? next().proxyModule(at(proxyFile)) : null;
  changes.push(
    createFile(
      viteConfig,
      viteConfigText({
        facts,
        buildStatements,
        buildImports,
        aliases,
        packageAliases,
        tsconfigPaths,
        // The public-file guard first: Nitro runs plugins in order and, once one is async, runs the rest
        // after the server has taken its fetch handler, so a guard installed later would never see a
        // request (static-proxy.ts refuses to start then).
        nitroPlugins: [
          ...(proxyFile ? [`${STAND_INS_DIR}/static-proxy-entry.ts`] : []),
          // Wrap the public-file guard as well as the dynamic handler.
          `${STAND_INS_DIR}/forwarded-headers-nitro.ts`,
          `${STAND_INS_DIR}/runtime-env.ts`,
          `${STAND_INS_DIR}/exit-on-signal.ts`,
          `${STAND_INS_DIR}/server-function-pages-runtime.ts`,
          ...(instrumentationFile ? [INSTRUMENTATION_ENTRY] : []),
        ],
        inlinedReads: assets.inlined.map((asset) => ({
          ...asset,
          module: fromConfig(asset.module),
          file: fromConfig(asset.file),
        })),
        runtimeAssets: assets.runtimeAssets.map((asset) => ({ ...asset, module: fromConfig(asset.module) })),
        runtimePackages: assets.runtimePackages,
        workspaceDepth: app.dir === "." ? 0 : app.dir.split("/").filter(Boolean).length,
        traceRoutes: routeFiles.filter(route => route.kind === "page" || route.kind === "route")
          .map(route => route.path),
        extraAliases: geistFonts ? [geistFontsAlias] : [],
        serverExternals: inventory.serverExternals,
        serverFileAssetPackages: inventory.serverFileAssetPackages,
        nextPeers: inventory.packagesImportingNext,
        clientReferenceFiles: code.clientReferenceFiles,
        runtimeConfig,
        rscRequestEntry,
      }),
    ),
    createFile(
      at(`${START_SRC}/server.ts`),
      serverEntryText(
        Boolean(proxyFile),
        code.actionModules.map((m) =>
          relativePath(`${START_SRC}/server.ts`, m).replace(/\.[jt]sx?$/, ""),
        ),
        NEXT_CONFIG_AT_BUILD,
      ),
    ),
    ...(boundary ? [
      createFile(
        at(`${STAND_INS_DIR}/proxy-pipeline.ts`),
        proxyPipelineText(NEXT_CONFIG_AT_BUILD, boundary),
      ),
      createFile(at(`${STAND_INS_DIR}/static-proxy-entry.ts`), staticProxyEntryText),
    ] : []),
    ...(instrumentationFile ? [createFile(
      at(INSTRUMENTATION_ENTRY),
      instrumentationEntryText(relativePath(at(INSTRUMENTATION_ENTRY), instrumentationFile)),
    )] : []),
    createFile(
      at(`${STAND_INS_DIR}/base-path-middleware.ts`),
      basePathMiddlewareText(NEXT_CONFIG_AT_BUILD),
    ),
    createFile(at(`${START_SRC}/router.tsx`), routerText),
  );
  written.push(
    ...(proxyFile ? [at(`${STAND_INS_DIR}/proxy-pipeline.ts`), at(`${STAND_INS_DIR}/static-proxy-entry.ts`)] : []),
    ...(instrumentationFile ? [at(INSTRUMENTATION_ENTRY)] : []),
    viteConfig,
    at(`${START_SRC}/server.ts`),
    at(`${STAND_INS_DIR}/base-path-middleware.ts`),
    at(`${START_SRC}/router.tsx`),
  );
  if (files.exists(at("next-env.d.ts")))
    changes.push(deleteFile(at("next-env.d.ts")));
  const turbo = turboOutputs(app);
  changes.push(...turbo.changes);
  written.push(...turbo.written);
  return {
    changes,
    written,
    facts,
    dropped: facts.dropped,
    unknown: facts.unknown,
    inlinedFiles: assets.inlined.map((r) => `${r.module}: ${r.file}`),
    flagged: [
      ...sharedActionFlags(inventory.proxyFile ? files.read(at(inventory.proxyFile)) : null, actionPages),
      ...(boundary?.flag ? [boundary.flag] : []),
      ...assets.flagged,
      ...assets.runtimeFlags,
      ...(facts.runtimeFiles ? runtimeFilesLimitFlags(assets.runtimeAssets, viteConfig) : []),
      ...(config && facts.staticExportLine !== undefined
        ? [{ file: config.file, line: facts.staticExportLine, why: STATIC_EXPORT_GAP }]
        : []),
      ...(config && facts.unreadableServerActions
        ? [{ file: config.file, line: facts.unreadableServerActions.line, why: facts.unreadableServerActions.why }]
        : []),
      ...(facts.unreadConfig ? [facts.unreadConfig] : []),
      ...(facts.computedTargets ?? []),
      ...(config ? (facts.commonJsOnly ?? []).map(({ name, line }) => ({
        file: config.file,
        line,
        why: `next.config uses ${name}, which CommonJS has and app.config.ts (an ES module, with require from createRequire) doesn't: ${name === "require.main" ? "it isn't the server's entry module there" : "it's undefined there"}; rewrite that part of app.config.ts`,
      })) : []),
      ...(config ? (facts.esmOnlyRequires ?? []).map((name) => ({
        file: config.file,
        line: 1,
        why: `next.config requires ${name}, a package with only an ES module entry: require() can't load it in app.config.ts (the build fails). Load it with await import(${JSON.stringify(name)}) there.`,
      })) : []),
      ...(facts.unreadAllowedOrigins ? [facts.unreadAllowedOrigins] : []),
      ...turbo.flagged,
      ...(config && facts.mdx && !facts.mdx.options
        ? [{ file: config.file, line: facts.mdx.line, why: `@next/mdx's options aren't converted (${facts.mdx.why}); .mdx won't compile until vite.config.ts's commented @mdx-js/rollup stub is filled in` }]
        : []),
      // pageExtensions has a flag of its own (the run's inventory depends on it).
      ...(config?.unknownOptions ?? [])
        .filter(({ why }) => why !== app.pageExtensionsUnknown?.why)
        .map(({ line, why }) => ({
        file: config!.file,
        line,
        why: `${why}: whatever they set isn't in app.config.ts or vite.config.ts; add it by hand`,
      })),
      ...(inventory.configUnreadable
        ? [
            {
              file: inventory.configUnreadable.file,
              why: `${inventory.configUnreadable.why}. It stays as it is and app.config.ts is empty: move its redirects, rewrites, headers and env to app.config.ts and vite.config.ts by hand, then delete it`,
            },
          ]
        : []),
    ],
  };
}

/**
 * Turborepo restores a task's `outputs` on a cache hit, so Next.js's `.next/**` there would bring
 * back no server. Only outputs that resolve to the migrated app change, and only those entries, in
 * place: comments and formatting stay byte for byte. In the app's own `turbo.json`/`turbo.jsonc` and
 * the root's `<app>#task` entries a positive `.next` glob becomes `.output/**`; in the root's shared
 * tasks, which other Next.js apps may still use, `.output/**` goes beside the last one. A
 * `$TURBO_ROOT$/<app>/.next/...` glob is the app's wherever it is written. Tasks scoped to another
 * package, and tasks with only `!.next/...` globs, are left alone; an app config that `extends`
 * something other than the root is flagged, since what it inherits isn't checked.
 */
function turboOutputs(app: NextApp): Written & { flagged: Flag[] } {
  const changes: CommitChange[] = [];
  const written: string[] = [];
  const flagged: Flag[] = [];
  const name = (parseJsonc(files.read(app.manifest)) as { name?: string }).name;
  const appDir = app.dir === "." || app.dir === "" ? "" : app.dir.replace(/\/$/, "");
  const anchoredPrefix = `$TURBO_ROOT$/${appDir ? `${appDir}/` : ""}`;
  const isNextGlob = (glob: string) => /^(\.\/)?\.next(\/|$)/.test(glob);
  const configsIn = (dir: string) =>
    ["turbo.json", "turbo.jsonc"]
      .map((file) => (dir ? `${dir}/${file}` : file))
      .filter((file) => files.exists(file));
  const appConfigs = configsIn(appDir);
  const rootConfigs = appDir ? configsIn("") : [];
  const pairsOf = (object: SgNode) => object.children().filter((c) => c.kind() === "pair");
  const keyOf = (pair: SgNode): string | null => {
    try {
      return JSON.parse(pair.field("key")?.text() ?? "") as string;
    } catch {
      return null;
    }
  };
  for (const path of [...appConfigs, ...rootConfigs]) {
    const isAppConfig = appConfigs.includes(path);
    const text = files.read(path);
    const top = parse({ text, path }, { language: "json" })
      .root()
      .children()
      .find((c) => c.kind() === "object");
    if (!top) continue;
    if (isAppConfig && appDir) {
      const extendsPair = pairsOf(top).find((p) => keyOf(p) === "extends");
      const extended: unknown = extendsPair ? parseJsonc(extendsPair.field("value")?.text() ?? "[]") : [];
      if (Array.isArray(extended) && extended.some((e) => e !== "//"))
        flagged.push({
          file: path,
          line: extendsPair!.range().start.line + 1,
          why: `extends ${JSON.stringify(extended)}: outputs inherited from there aren't checked; make sure the build caches .output/** instead of .next`,
        });
    }
    const lines = text.split("\n");
    const edits: CommitChange[] = [];
    for (const section of pairsOf(top)) {
      if (!/^(tasks|pipeline)$/.test(keyOf(section) ?? "")) continue;
      const tasks = section.field("value");
      if (tasks?.kind() !== "object") continue;
      for (const task of pairsOf(tasks)) {
        const taskName = keyOf(task) ?? "";
        const scope = taskName.includes("#") ? taskName.slice(0, taskName.lastIndexOf("#")) : null;
        // Which package a relative glob resolves to: the config's own in a package config, every
        // package for a shared root task, the named one for `pkg#task` (the root for `//#task`).
        const own = isAppConfig ? scope === null : scope !== null && scope === name;
        const shared = !isAppConfig && scope === null;
        const options = task.field("value");
        const outputs =
          options?.kind() === "object"
            ? pairsOf(options).find((p) => keyOf(p) === "outputs")?.field("value")
            : undefined;
        if (outputs?.kind() !== "array") continue;
        const entries = outputs.children().filter((c) => c.kind() === "string");
        const values = entries.map((entry) => {
          try {
            return JSON.parse(entry.text()) as string;
          } catch {
            return "";
          }
        });
        let lastShared: SgNode | null = null;
        for (const [i, entry] of entries.entries()) {
          const value = values[i]!;
          if (value.startsWith("!")) continue;
          if (value.startsWith(anchoredPrefix) && isNextGlob(value.slice(anchoredPrefix.length)))
            edits.push(replace(entry, JSON.stringify(`${anchoredPrefix}.output/**`)));
          else if (own && isNextGlob(value)) edits.push(replace(entry, JSON.stringify(".output/**")));
          else if (shared && isNextGlob(value)) lastShared = entry;
        }
        if (lastShared && !values.includes(".output/**")) {
          // The engine indents an edit's later lines as the node's first line.
          const lineText = lines[lastShared.range().start.line] ?? "";
          const ownLine = lineText.trimStart().startsWith(lastShared.text());
          edits.push(
            replace(lastShared, `${lastShared.text()}${ownLine ? ",\n" : ", "}".output/**"`),
          );
        }
      }
    }
    if (!edits.length) continue;
    changes.push(...edits);
    written.push(path);
  }
  return { changes, written, flagged };
}

/**
 * tsconfig.json without Next.js's plugin and generated types, with the stand-ins as `paths`; and
 * an existing vitest config with the same next/* aliases as vite.config.ts, running the packages
 * that import next/* themselves (the Next.js model's `packagesImportingNext()`) through Vite so
 * the aliases reach them.
 */
function typeAndTestSetup(
  app: NextApp,
  packagesImportingNext: readonly string[],
  unusedStandIns: readonly string[] = [],
  nextConfig?: FromStep<NextConfigObject> | null,
  effective?: FromStep<ReturnType<typeof readAppTsconfig>>,
): Written & { flagged: Flag[]; jest: false | "next" | "plain" } {
  const at = (path: string) => inApp(app, path);
  const aliases = standInAliases(unusedStandIns);
  const changes: CommitChange[] = [];
  const written: string[] = [];
  const flagged: Flag[] = [];
  const tsconfig = at("tsconfig.json");
  const tsOptions = effective?.options ?? {};
  const incompletePaths = effective?.unresolved ?? [];
  if (incompletePaths.length && effective) {
    const advice = effective.ambiguousStore
      ? "the entire config was left unchanged. Restore readable package links or make the package resolution unambiguous before rerunning."
      : "paths were left alone to avoid hiding inherited aliases. Install the config packages, then add the generated next/* aliases to the effective compiler paths.";
    flagged.push({ file: effective.file, why: `tsconfig extends could not be resolved (${incompletePaths.join("; ")}); ${advice}` });
  }
  if (!effective?.ambiguousStore && files.exists(tsconfig)) {
    const text = files.read(tsconfig);
    const root = parse({ text, path: tsconfig }).root();
    const config = parseJsonc(text);
    changes.push(
      replace(
        root.children().find((c) => c.isNamed()) ?? root,
        JSON.stringify(migrateTsconfig(config, aliases, effective), null, 2),
      ),
    );
    written.push(tsconfig);
  }
  const vitestConfig = [
    "vitest.config.ts",
    "vitest.config.mts",
    "vitest.config.js",
    "vitest.config.mjs",
  ]
    .map(at)
    .find((f) => files.exists(f));
  if (vitestConfig) {
    const text = files.read(vitestConfig);
    const migrated = migrateVitestConfig(text, nextAliasLines(aliases), [
      ...packagesImportingNext,
    ]);
    if (migrated === null)
      flagged.push({
        file: vitestConfig,
        why: "tests still resolve next/* to Next.js; add vite.config.ts's next/* aliases to this config",
      });
    else {
      changes.push(
        replace(parse({ text, path: vitestConfig }).root(), migrated),
      );
      written.push(vitestConfig);
    }
  }
  const scripts = (parseJsonc(files.read(at("package.json"))) as { scripts?: Record<string, string> }).scripts;
  const scriptedJest = Object.values(scripts ?? {}).some(script => /\bjest(?=\s).*?(?:\s--config(?=[=\s]|$)|\s-c(?=[=\s]|$))/.test(script));
  if (scriptedJest)
    flagged.push({ file: at("package.json"), why: "Jest configs selected through a script (jest --config …) aren't found by the jest.config.* filename scan. The migration left Jest config unchanged; add the generated next/* aliases and check Start/Nitro ESM interoperability manually." });
  const jestConfig = scriptedJest ? undefined : ["ts", "mts", "cts", "js", "mjs", "cjs"]
    .map((ext) => at(`jest.config.${ext}`))
    .find((path) => files.exists(path));
  let jest: false | "next" | "plain" = false;
  if (jestConfig) {
    const text = files.read(jestConfig);
    if (/["']next\/jest(?:\.js)?["']/.test(text)) {
      const root = parse({ path: jestConfig, text }).root();
      const sources = specifierStrings(root).filter((literal) => /^["']next\/jest(?:\.js)?["']$/.test(literal.text()));
      const source = sources.length === 1 ? sources[0] : undefined;
      const clause = source?.parent()?.children().find((child) => child.kind() === "import_clause");
      const binding = clause?.children().filter((child) => child.isNamed());
      const required = source?.parent()?.parent();
      const variable = required?.field("function")?.text() === "require" ? required.parent() : null;
      const commonJs = variable?.kind() === "variable_declarator" && variable.field("name")?.kind() === "identifier";
      const name = binding?.length === 1 && binding[0]?.kind() === "identifier"
        ? binding[0].text() : commonJs ? variable.field("name")?.text() ?? "" : "";
      const calls = name ? root.findAll({ rule: { kind: "call_expression" } })
        .filter((call) => call.field("function")?.text() === name) : [];
      const defaultExport = root.children().find((node) => node.kind() === "export_statement" && /^export\s+default\b/.test(node.text()));
      const cjsExports = root.children().filter((node) => node.kind() === "expression_statement")
        .flatMap((node) => node.children().filter((child) => child.kind() === "assignment_expression" && child.field("left")?.text() === "module.exports"));
      const exported = defaultExport?.field("value") ?? defaultExport?.field("declaration") ??
        (cjsExports.length === 1 ? cjsExports[0]?.field("right") : null);
      const paths = Object.entries(effective?.appPaths ?? {});
      const baseUrl = typeof tsOptions.baseUrl === "string" && effective
        ? tsconfigRelative(effective.appDir, effective.base).replace(/^\.\//, "") : undefined;
      const support = `${STAND_INS_DIR}/jest`;
      const options = nextJestOptions(nextConfig);
      const generated = {
        "config.cjs": jestSetup({
          ...Object.fromEntries(paths.map(([key, values]) => [key, [...values]])),
          ...aliases,
        }, {
          baseUrl,
          transpilePackages: options.transpilePackages,
          experimentalDecorators: tsOptions.experimentalDecorators === true,
          emitDecoratorMetadata: tsOptions.emitDecoratorMetadata === true,
          jsxImportSource: typeof tsOptions.jsxImportSource === "string" ? tsOptions.jsxImportSource : undefined,
        }),
        "config.d.cts": JEST_CONFIG_TYPES,
        "resolver.cjs": JEST_RESOLVER,
        "web-platform.cjs": JEST_WEB_PLATFORM,
        "node-web-platform.cjs": JEST_NODE_WEB_PLATFORM,
        "style.cjs": `module.exports = {};\n`,
        "asset.cjs": `module.exports = { src: "/img.jpg", height: 24, width: 24, blurDataURL: "data:image/png;base64,imagedata" };\n`,
      };
      if (source && exported && calls.length === 1 &&
          /^\(\s*\{\s*(?:(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)*dir\s*:\s*["']\.\/?["']\s*,?\s*\}\s*\)$/.test(calls[0]!.field("arguments")?.text() ?? "") &&
          !incompletePaths.length &&
          (baseUrl === undefined || /^(?:\.\/)?[\w./-]+$/.test(baseUrl) && !baseUrl.includes("..")) &&
          paths.every(([key, values]) => (key.match(/\*/g)?.length ?? 0) < 2 &&
            Array.isArray(values) && values.every((value) => typeof value === "string" && !value.startsWith("/") && !value.includes(".."))) &&
          !Object.keys(generated).some((file) => files.exists(at(`${support}/${file}`)))) {
        changes.push(replace(source, JSON.stringify(`./${support}/config.cjs`)));
        const declared = defaultExport?.field("declaration")?.field("name")?.text();
        if (declared && defaultExport) {
          changes.push(replace(defaultExport, `${exported.text()}\nexport default ${name}.finalize(${declared});`));
        } else {
          changes.push(replace(exported, `${name}.finalize(${exported.text()})`));
        }
        flagged.push(...options.flagged);
        const projectEntries = root.findAll({ rule: { any: [
          { kind: "pair" }, { kind: "assignment_expression" }, { kind: "shorthand_property_identifier" },
        ] } });
        for (const project of projectEntries) {
          const left = project.field("left");
          const key = project.kind() === "shorthand_property_identifier" ? project.text()
            : (project.field("key") ?? left?.field("property") ?? left?.field("index"))?.text().replace(/^["']|["']$/g, "");
          if (key !== "projects") continue;
          const value = project.field("value") ?? project.field("right");
          if (value?.kind() === "array" && value.children().every((item) => !item.isNamed() || item.kind() === "object" || item.kind() === "comment")) continue;
          flagged.push({
            file: jestConfig,
            line: project.range().start.line + 1,
            why: "external Jest project configs are not changed by the Start finalizer; apply the generated Jest wrapper and its Start dependency transforms to each external project",
          });
        }
        written.push(jestConfig);
        for (const [file, content] of Object.entries(generated)) {
          const path = at(`${support}/${file}`);
          changes.push(createFile(path, content));
          written.push(path);
        }
        jest = "next";
      } else {
        flagged.push({ file: jestConfig, why: "this app's tests use next/jest; replace that wrapper with a plain Jest config, add a TypeScript/JSX transformer, CSS/image mocks, env loading and moduleNameMapper entries for tsconfig and the generated next/* stand-ins; test Start's ESM dependencies under your Jest resolver" });
      }
    } else {
      const root = parse({ path: jestConfig, text }).root();
      const support = `${STAND_INS_DIR}/jest`;
      const plan = plainJestPlan(root, `./${support}/config.cjs`);
      const generated = {
        "config.cjs": plainJestSetup(aliases),
        "config.d.cts": PLAIN_JEST_TYPES,
        "resolver.cjs": PLAIN_JEST_RESOLVER,
        "web-platform.cjs": JEST_WEB_PLATFORM,
        "node-web-platform.cjs": JEST_NODE_WEB_PLATFORM,
      };
      if (plan && !Object.keys(generated).some(file => files.exists(at(`${support}/${file}`)))) {
        changes.push(replace(root, plan.text));
        written.push(jestConfig);
        for (const [file, content] of Object.entries(generated)) {
          const path = at(`${support}/${file}`);
          changes.push(createFile(path, content));
          written.push(path);
        }
        jest = "plain";
        flagged.push({ file: jestConfig, why: "kept the app's CommonJS ts-jest transformer and mappings, and added scoped Start/Nitro ESM transforms and next/* stand-in aliases. Rerun the tests and adapt assertions about Next's old document wrapper or startup runtime branches." });
      } else {
        flagged.push({ file: jestConfig, why: "the custom Jest config was left unchanged; only a single-project CommonJS ts-jest config with one recognized transform and no custom resolver is wrapped. Add the generated next/* stand-in aliases and configure the resolver and transform for the Start/Nitro ESM modules your tests import. Configs selected through a script (jest --config …) aren't found by the filename scan." });
      }
    }
  }
  return { changes, written, flagged, jest };
}

function nextJestOptions(config?: FromStep<NextConfigObject> | null): { transpilePackages: string[]; flagged: Flag[] } {
  const transpilePackages: string[] = [];
  const flagged: Flag[] = [];
  if (!config) return { transpilePackages, flagged };
  const warn = (name: string, line?: number) => flagged.push({
    file: config.file, line,
    why: `Next's Jest transformer used ${name}; the generated SWC transform does not reproduce those custom options. Port the options to the Jest transformer or add the appropriate test aliases/mocks.`,
  });
  if (config.kind !== "object") {
    warn("options from this unreadable config");
    return { transpilePackages, flagged };
  }
  const root = parse({ path: config.file, text: files.read(config.file) }).root();
  const object = root.findAll({ rule: { kind: "object" } })
    .find((node) => node.range().start.index === config.start && node.range().end.index === config.end);
  const properties = (node: SgNode | null | undefined) => node?.children().filter((child) => child.kind() === "pair") ?? [];
  const warnPair = (pair: SgNode) => warn(keyOf(pair) ?? "an unknown option", pair.range().start.line + 1);
  for (const pair of properties(object)) {
    const key = keyOf(pair);
    const value = pair.field("value");
    if (key === "transpilePackages") {
      const items = value?.children().filter((item) => item.isNamed() && item.kind() !== "comment") ?? [];
      const names = items.map(stringValue);
      if (value?.kind() === "array" && names.every((name): name is string => name !== null))
        transpilePackages.push(...names);
      else warnPair(pair);
    }
    if (key === "compiler" || key === "modularizeImports" || key === "swcPlugins") warnPair(pair);
    if (key === "experimental")
      for (const option of properties(value))
        if (keyOf(option) === "swcPlugins") warnPair(option);
  }
  return { transpilePackages, flagged };
}

function isAppJestConfig(path: string): boolean {
  return /^jest\.config\.[cm]?[jt]s$/.test(path);
}

const SAME_MAJOR = new Set([
  "@babel/core",
  "babel-plugin-react-compiler",
  "@tanstack/react-query",
]);

const versionParts = (v: string) => v.split(/[.-]/).slice(0, 3).map(Number);
function atLeast(version: string, floor: string): boolean {
  const [a, b] = [versionParts(version), versionParts(floor)];
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return true;
}

/** A catalog entry to raise to the version Start needs, and the packages that take the entry. */
interface CatalogRaise {
  file: string;
  catalog: string;
  name: string;
  range: string;
  /** Directories of the repository's packages that declare `name` through this catalog entry. */
  packages: string[];
}

/**
 * What other packages in the target declare for the dependencies Start needs, so the app shares
 * their copy: a second copy of Vite breaks the plugins' types. A range new enough is reused as
 * written ("catalog:test", "^5.90.0"); a catalog entry on the same major but too old is raised,
 * and the app takes the catalog ref.
 */
function workspaceVersions(app: NextApp): {
  versions: Record<string, string>;
  raise: CatalogRaise[];
} {
  const wanted = Object.assign({}, ...Object.values(VERSIONS)) as Record<
    string,
    string
  >;
  const versions: Record<string, string> = {};
  const raise: CatalogRaise[] = [];
  const deps = dependencies();
  for (const pkg of deps.packages({ all: true })) {
    if (pkg.dir === app.dir) continue;
    for (const [name, version] of Object.entries(wanted)) {
      if (versions[name]) continue;
      const declaration = pkg.declaration(name);
      const min = declaration?.minVersion();
      if (!declaration || !min) continue;
      const sameMajor = versionParts(min)[0] === versionParts(version)[0];
      if (atLeast(min, version) || (sameMajor && SAME_MAJOR.has(name))) {
        versions[name] = declaration.range;
      } else if (sameMajor && declaration.catalog) {
        const { file, name: catalog } = declaration.catalog;
        versions[name] = declaration.range;
        raise.push({
          file,
          catalog,
          name,
          range: `^${version}`,
          packages: deps
            .declarations(name)
            .flatMap((d) =>
              d.catalog?.file === file && d.catalog.name === catalog
                ? [d.package.dir]
                : [],
            ),
        });
      }
    }
  }
  return { versions, raise };
}

type DependencySection = "prod" | "dev";

/**
 * What changes in the app's package.json and the catalogs, as plain data for `codemod/deps`: the
 * packages that go, the ones Start needs (reusing a range or catalog ref another package of the
 * repository already has), catalog entries to raise, and the scripts that ran the Next.js CLI.
 */
interface ManifestPlan {
  remove: { name: string; kind: DependencySection }[];
  add: { name: string; range: string; kind: DependencySection }[];
  raise: CatalogRaise[];
  scripts: { name: string; command: string }[];
  flagged: Flag[];
}

/** Lint configs may compose Next rules with unrelated project/security rules. Keep their
 * tooling dependencies until someone can remove the Next-specific entries separately. */
function lintUsers(app: NextApp): Map<string, string> {
  const names = ["eslint-config-next", "@next/eslint-plugin-next"];
  const configs = [
    "eslint.config.js", "eslint.config.mjs", "eslint.config.cjs", "eslint.config.ts",
    "eslint.config.mts", "eslint.config.cts", ".eslintrc", ".eslintrc.js",
    ".eslintrc.cjs", ".eslintrc.yml", ".eslintrc.yaml", ".eslintrc.json",
  ];
  const users = new Map<string, string>();
  for (const config of new Set(configs.flatMap((file) => [inApp(app, file), file]))) {
    const text = readIfThere(config);
    if (!text) continue;
    for (const name of names)
      if (text.includes(name)) users.set(name, config);
    const bareYamlExtends = /(?:^|\/)\.eslintrc(?:\.ya?ml)?$/.test(config) &&
      /^[ \t]*(?:extends:[ \t]*|-[ \t]+)next(?:\/[\w-]+)?[ \t]*(?:#[^\n]*)?$/m.test(text);
    if (/["']next(?:\/[^"']*)?["']/.test(text) || bareYamlExtends)
      users.set("eslint-config-next", config);
  }
  const lint = JSON.stringify(JSON.parse(files.read(app.manifest)).eslintConfig ?? null);
  for (const name of names)
    if (lint.includes(name)) users.set(name, app.manifest);
  if (/"next(?:\/[^"]*)?"/.test(lint)) users.set("eslint-config-next", app.manifest);
  return users;
}

function manifestPlan(
  app: NextApp,
  setup: FromStep<Pick<BuildSetup, "facts"> & { jest: false | "next" | "plain" }>,
  replaced: readonly string[],
): ManifestPlan {
  const manifest = dependencies().package(app.dir)!;
  const declared = (kind: DependencySection) =>
    Object.fromEntries(
      manifest.declarations({ kinds: kind }).map((d) => [d.name, d.range]),
    );
  const before = {
    dependencies: declared("prod"),
    devDependencies: declared("dev"),
  };
  const resolved = Object.fromEntries(
    manifest
      .declarations()
      .filter((d) => d.protocol === "catalog" && d.resolved)
      .map((d) => [d.name, d.resolved!]),
  );
  const workspace = workspaceVersions(app);
  const eslint = lintUsers(app);
  const overridden: [string, string][] = [];
  const after = startDependencies(
    before,
    setup.facts as ConfigFacts,
    replaced.filter((name) => !eslint.has(name)),
    workspace.versions,
    resolved,
    overridden,
  );
  if (setup.jest) {
    const nextRange = resolved.next ?? before.dependencies.next ?? before.devDependencies.next;
    for (const [name, version] of Object.entries({
      "@swc/core": "^1.16.31",
      "@swc/jest": "^0.2.39",
      ...(setup.jest === "next" ? {
        // A pnpm catalog entry is keyed by package name. The new package cannot
        // use next's catalog reference; use its resolved range or the supported major.
        "@next/env": nextRange && /^\s*[\^~=]?\s*16\./.test(nextRange) ? nextRange : "^16.0.0",
        "identity-obj-proxy": "^3.0.0",
      } : {}),
    }))
      if (!after.dependencies[name] && !after.devDependencies[name])
        after.devDependencies[name] = version;
  }
  const plan: ManifestPlan = {
    remove: [],
    add: [],
    raise: workspace.raise,
    scripts: [],
    flagged: [
      ...[...eslint].filter(([name]) => name in before.dependencies || name in before.devDependencies)
        .map(([name, file]) => ({ file, why: `kept ${name} because the ESLint config still uses it; review the Next-specific rules` })),
      ...overridden.map(([name, entry]) => ({
        file: app.manifest,
        why: `${name}: its catalog entry is ${entry}, older than TanStack Start needs, so this package now declares ${after.dependencies[name] ?? after.devDependencies[name]} itself; raise the catalog entry instead if the whole workspace should move`,
      })),
    ],
  };
  const originalReactTypes = before.devDependencies["@types/react"] ?? before.dependencies["@types/react"];
  if (originalReactTypes && majorOf(originalReactTypes) === 18)
    plan.flagged.push({
      file: app.manifest,
      why: "upgraded @types/react from 18 to 19; React 19 RefObject<T> no longer adds null to current. Update props that accept nullable refs to RefObject<T | null> and typecheck the app.",
    });
  for (const [section, kind] of [
    ["dependencies", "prod"],
    ["devDependencies", "dev"],
  ] as const) {
    for (const name of Object.keys(before[section]))
      if (!(name in after[section])) plan.remove.push({ name, kind });
    for (const [name, range] of Object.entries(after[section]))
      if (before[section][name] !== range) plan.add.push({ name, range, kind });
  }
  const scripts: Record<string, unknown> =
    JSON.parse(files.read(manifest.manifest)).scripts ?? {};
  for (const [name, command] of Object.entries(scripts)) {
    if (typeof command !== "string") continue;
    const { command: migrated, problems } = migrateScript(command);
    if (migrated !== command) plan.scripts.push({ name, command: migrated });
    for (const problem of problems)
      plan.flagged.push({ file: app.manifest, why: `script ${name}: ${problem}` });
    if (/\.next\/(?:standalone|static)\b|\bnext-ws\s+patch\b/.test(migrated))
      plan.flagged.push({
        file: app.manifest,
        why: `script ${name} still references Next.js build output or patches Next.js; review it for the Start deployment`,
      });
    // `node server.js` with no server.js in the app is the server Next.js's standalone build writes
    // (PeaNUT's start script, run inside its Docker image).
    else if (
      /(?:^|[\s;&|(])node\s+(?:\.\/)?server\.js\b/.test(migrated) &&
      !files.exists(app.dir === "." ? "server.js" : `${app.dir}/server.js`)
    )
      plan.flagged.push({
        file: app.manifest,
        why: `script ${name} runs server.js, which the app doesn't have: it's the server Next.js's standalone build writes. The build now writes Nitro's server; run it with node .output/server/index.mjs from the app's directory`,
      });
  }
  return plan;
}

const SECTION_OF: Record<DependencySection, "dependencies" | "devDependencies"> = {
  prod: "dependencies",
  dev: "devDependencies",
};

/**
 * Applies a manifest plan: the app's package.json as one edit (its dependencies and scripts; the
 * published CLI's `codemod/deps` has no script edits, and a deps edit and a committed edit can't
 * share a file in one step), and the catalog entries to raise with `codemod/deps`, which edits the
 * catalog's file. Call it inside the step that commits: it commits the package.json edit itself.
 * Names the files it edited.
 */
function applyManifestPlan(
  app: NextApp,
  plan: FromStep<ManifestPlan>,
): string[] {
  const repository = dependencies();
  for (const { name, range, packages } of plan.raise)
    repository.bump(name, range, { in: packages });
  const manifest = inApp(app, "package.json");
  const edited = [...new Set(repository.edits.map((edit) => edit.file))];
  if (edited.includes(manifest))
    throw new Error(
      `${manifest}: raising a catalog entry edited the app's package.json, which this step also rewrites`,
    );
  if (!plan.remove.length && !plan.add.length && !plan.scripts.length)
    return edited;
  const text = files.read(manifest);
  const json = JSON.parse(text);
  const touched = new Set<string>();
  for (const { name, kind } of plan.remove) {
    const section = SECTION_OF[kind];
    if (json[section]) delete json[section][name];
    touched.add(section);
  }
  for (const { name, range, kind } of plan.add) {
    const section = SECTION_OF[kind];
    json[section] ??= {};
    json[section][name] = range;
    touched.add(section);
  }
  for (const section of touched)
    if (json[section])
      json[section] = Object.fromEntries(
        Object.entries(json[section]).sort(([a], [b]) => a.localeCompare(b)),
      );
  for (const { name, command } of plan.scripts) {
    json.scripts ??= {};
    json.scripts[name] = command;
  }
  // The file's own style: its indentation (spaces or tabs), line endings and final newline.
  const indent = /\n([ \t]+)"/.exec(text)?.[1] ?? "  ";
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const next = `${JSON.stringify(json, null, indent).replace(/\n/g, eol)}${/\r?\n$/.test(text) ? eol : ""}`;
  // The whole file, final newline included (the JSON root may stop before it).
  const edit = parse({ text, path: manifest }).root().replace(next);
  edit.startPos = 0;
  edit.endPos = utf8Length(text);
  commitChanges([edit]);
  return [...edited, manifest];
}

interface EmitContext {
  /** Facts for every source file the route uses (page, layout, loading, error, not-found). */
  facts: (file: string) => RouteModuleFacts;
  /** Import specifier of a generated support module from `fromFile`: `support(from, "metadata")`. */
  support: (fromFile: string, module: string) => string;
  /** Parallel-route slots next to a layout (`@modal` folders), by name. */
  slots: (layoutFile: string) => string[];
  /** The route's image metadata files (opengraph-image.tsx), as metadataToHead()'s third argument. */
  fileImages?: string;
  rootParamNames?: readonly string[];
  serverNotFound?: string | null;
  /** For the layout that renders the document: the <html>/<body> attributes it computes, which its beforeLoad returns. */
  documentSlice?: DocumentSlice;
  /** A layout guard's notFound() shows at this route: its head adds that layout's metadata (routeHead). */
  guardBoundary?: boolean;
}

/** Keep the scope open across direct calls, metadata and the RSC renderer's async work. */
function renderHandler(body: string, imports: Imports, route: PlannedRoute, ctx: EmitContext): string {
  if (!ctx.rootParamNames?.length) return `async (${handlerArgs(body)}) => ${body}`;
  imports.add(ctx.support(route.routeFile, ROOT_PARAMS_MODULE), "withRootParams");
  // Like the page's params, these come from the loader's RPC data, not a server route match.
  // They are render inputs, not trusted request data for authorization.
  const params = paramsExpression(route.params.filter(param => ctx.rootParamNames?.includes(param.name)), "data.params");
  return `async ({ data }) => withRootParams(${params}, async () => ${body})`;
}

/** The text of one planned route file that renders or calls the Next.js module it was planned for. The root route is `migrateRoot`'s. */
function emitRoute(route: PlannedRoute, ctx: EmitContext): string {
  switch (route.kind) {
    case "page":
      return ctx.facts(route.source).client
        ? emitClientPage(route, ctx)
        : emitServerPage(route, ctx);
    case "layout":
      return ctx.facts(route.source).client
        ? emitClientLayout(route, ctx)
        : emitServerLayout(route, ctx);
    case "handler":
      return emitHandler(route, ctx);
    case "missing":
      return emitMissingPage(route, ctx);
    case "root":
      throw new Error("the root route is emitted by emitRoot");
  }
}

/** Adds a support module's import to a route file when its text uses it. */
interface Use {
  syncable(): string;
  settle(): string;
  /** Next.js's params for this route: nextParamsExpression. */
  params(from: string, path: string, form: "page" | "metadata" | "handler"): string;
}

const importing = (
  imports: Imports,
  ctx: EmitContext,
  route: PlannedRoute,
): Use => ({
  syncable() {
    imports.addWhenUsed(
      ctx.support(route.routeFile, "next/syncable"),
      "syncable",
    );
    return "syncable";
  },
  settle() {
    imports.addWhenUsed(ctx.support(route.routeFile, "settle"), "settle");
    return "settle";
  },
  params(from, path, form) {
    return nextParamsExpression(route, imports, ctx, from, path, form);
  },
});

class Imports {
  private named = new Map<string, Set<string>>();
  private defaults: string[] = [];
  private optional = new Map<string, string>();
  add(from: string, ...names: string[]) {
    const set = this.named.get(from) ?? new Set<string>();
    for (const n of names) set.add(n);
    this.named.set(from, set);
  }
  addWhenUsed(from: string, name: string) {
    this.optional.set(name, from);
  }
  addDefault(name: string, from: string) {
    this.defaults.push(`import ${name} from ${JSON.stringify(from)};`);
  }
  addNamespace(name: string, from: string) {
    this.defaults.push(`import * as ${name} from ${JSON.stringify(from)};`);
  }
  /** The import lines for a file whose remaining text is `body`. */
  text(body = ""): string {
    for (const [name, from] of this.optional)
      if (new RegExp(`\\b${name}\\(`).test(body)) this.add(from, name);
    const named = [...this.named].map(
      ([from, names]) =>
        `import { ${[...names].sort().join(", ")} } from ${JSON.stringify(from)};`,
    );
    return [...named, ...this.defaults].join("\n");
  }
}

/** Boundary components (loading, error, not-found) and their route options. */
function boundaries(
  route: PlannedRoute,
  imports: Imports,
  ctx: EmitContext,
): RouteOption[] {
  const options: RouteOption[] = [];
  const add = (
    file: string | null,
    name: string,
    option: "pendingComponent" | "errorComponent" | "notFoundComponent",
  ) => {
    if (!file) return;
    imports.addDefault(name, relativeImport(route.routeFile, file));
    if (option === "errorComponent") {
      imports.add(ROUTER_PACKAGE, "useRouter");
      imports.add(ctx.support(route.routeFile, "client-navigation"), "NavigationError");
    }
    options.push({
      name: option,
      value:
        option === "errorComponent"
          ? `function RetryableRouteError({ error, reset }) { const router = useRouter(); const retry = () => { void router.invalidate().finally(reset); }; return <NavigationError error={error} fallback={<${name} {...{ error: error as Error & { digest?: string }, reset, retry, unstable_retry: retry }} />} />; }`
          : name,
    });
  };
  // `[...slug]` needs at least one segment in Next.js; TanStack's `$` also matches none (`/shop`).
  // That bare URL is no page: Next.js's root 404, as noPageNotFound answers any URL no page serves.
  if (route.kind === "page" && route.params.some((p) => p.from === "splat")) {
    imports.add(ctx.support(route.routeFile, "no-page"), "noPageNotFound");
    options.push({ name: "beforeLoad", value: "({ matches }) => {\n    noPageNotFound(matches);\n  }" });
  }
  // nextToStartPage: a page serves this URL (with a non-empty splat for a required catch-all). A layout
  // guard runs only then (src/start/no-page.ts); any other URL is the root 404 first, as in Next.js.
  // Every route that renders a page must set it, or its URL is a 404: a new kind of page route too
  // (shapes.test.ts checks every route file that imports a page module).
  // useParams() (src/start/next/navigation.ts) reads Next.js's params of the page it is on from nextToStartParams.
  if (route.kind === "page") {
    const page = route.params.some((p) => p.from === "splat") ? '"splat"' : "true";
    options.push({
      name: "staticData",
      value: `{ nextToStartPage: ${page}${readsSegments(route) ? `, nextToStartParams: ${paramSpec(route)}` : ""} }`,
    });
  }
  add(route.pending, "Pending", "pendingComponent");
  add(route.error, "RouteError", "errorComponent");
  const attached = !route.notFoundTarget || route.notFoundTarget === route.id;
  add(attached ? route.notFound : null, "NotFound", "notFoundComponent");
  if (!attached && route.notFound && (route.pending || route.outletSuspenseAncestor))
    imports.addDefault("NotFound", relativeImport(route.routeFile, route.notFound));
  return options;
}

/** The props object a Next page or layout function receives, built from route data. */
/** Emitted code awaits a component only when it may return a promise; awaiting a plain value fails lint. */
function mayBeAsync(facts: RouteModuleFacts): boolean {
  return facts.component.async || facts.component.kind === "reexport";
}

/**
 * The `Props` alias, for code that refers to it. It names the module's type, not the imported
 * component: a type that reads the import keeps it in the client bundle once the server function
 * handlers are gone, and with it the server code the component imports.
 */
function propsAlias(source: string, code: string): string {
  return /\bProps\b/.test(code)
    ? `\ntype Props = (Parameters<typeof import(${JSON.stringify(source)})["default"]> extends [infer P, ...unknown[]] ? P : unknown) & Record<string, unknown>;\n`
    : "";
}

/** A server function handler's parameter list, naming `data` only when the body reads it. */
function handlerArgs(code: string): string {
  return /\bdata\b/.test(code) ? "{ data }" : "";
}

/**
 * The props a page or layout gets. params and searchParams are promises that can also be read
 * synchronously (support/next/syncable.ts), as in Next.js 15, so pages written for Next.js 14 keep working.
 */
function nextProps(
  facts: RouteModuleFacts,
  route: PlannedRoute,
  use: Use,
  extra: string[] = [],
): { text: string; usesSearch: boolean } {
  const wanted = facts.component.props;
  const wants = (name: string) => wanted === null || wanted.includes(name);
  const fields: string[] = [];
  let usesSearch = false;
  // A layout may destructure only `children` and still declare the required Next.js
  // params prop on its type. Next supplies params whether or not the layout reads it.
  if ((route.kind === "layout" && facts.component.takesProps) ||
      (wants("params") && (route.params.length || wanted !== null))) {
    fields.push(
      `params: ${use.syncable()}(${use.params("data.params", "data.path", "page")}) as unknown as Props["params"]`,
    );
  }
  if (wants("searchParams") && route.kind === "page") {
    // Next passed the raw search object even when the app annotated assumed
    // keys narrowly; the generated loader keeps that contract without validating it.
    fields.push(
      `searchParams: ${use.syncable()}(data.search) as unknown as Props["searchParams"]`,
    );
    usesSearch = true;
  }
  fields.push(...extra);
  const text = `{ ${fields.join(", ")} }`;
  return {
    text: route.kind === "layout" && facts.component.takesProps
      ? `${text} as Props`
      : wanted === null && fields.length ? `(${text} as Props)` : text,
    usesSearch,
  };
}

function headOptions(
  facts: RouteModuleFacts,
  propsText: string,
  imports: Imports,
  sourceImport: string,
  ctx: EmitContext,
  routeFile: string,
  metadataBoundary?: boolean,
): { setup: string; returned: string[]; option: RouteOption | null; metadataResult: boolean } {
  let metadata = "undefined";
  let viewport = "undefined";
  let setup = "";
  // generateMetadata and generateViewport get Next.js's params decoded, where the page gets them encoded
  // (resolve-metadata.js reads the matched params as they are; app-render's getDynamicParam encodes them).
  propsText = propsText.replace(/, "page"\)/g, ', "metadata")');
  if (facts.metadata === "value") {
    imports.add(sourceImport, "metadata");
    metadata = "metadata";
  } else if (facts.metadata === "function") {
    imports.add(sourceImport, "generateMetadata");
    metadata = `await (generateMetadata as (...args: unknown[]) => ReturnType<typeof generateMetadata>)(${propsText}, undefined)`;
    if (metadataBoundary !== undefined) {
      imports.add(ctx.support(routeFile, "route-work"), "readRouteMetadata");
      setup = `const metadataResult = await readRouteMetadata(async () => ${metadata}, ${metadataBoundary});`;
      metadata = "metadataResult.ok === true ? metadataResult.value : undefined";
    }
  }
  if (facts.viewport === "value") {
    imports.add(sourceImport, "viewport");
    viewport = "viewport";
  } else if (facts.viewport === "function") {
    imports.add(sourceImport, "generateViewport");
    viewport = `await (generateViewport as (...args: unknown[]) => ReturnType<typeof generateViewport>)(${propsText})`;
  }
  if (metadata === "undefined" && viewport === "undefined" && !ctx.fileImages)
    return { setup, returned: [], option: null, metadataResult: false };
  imports.add(ctx.support(routeFile, "metadata"), "metadataToHead", "routeHead");
  return {
    setup,
    metadataResult: Boolean(setup),
    returned: [
      `head: metadataToHead(${metadata}, ${viewport}${ctx.fileImages ? `, ${ctx.fileImages}` : ""})`,
      ...(setup ? ["metadataFailure: metadataResult.ok === false ? metadataResult.failure : undefined"] : []),
    ],
    // routeHead applies the nearest layout's title template, as Next.js does.
    option: {
      name: "head",
      value: "(ctx) => routeHead(ctx.loaderData?.head, ctx)",
    },
  };
}

function failureView(route: PlannedRoute, imports: Imports, ctx: EmitContext): string {
  imports.add(ctx.support(route.routeFile, "route-result"), route.error ? "publicRouteError" : "ROUTE_FAILURE_MESSAGE");
  return `
function PageFailure({ digest }: { digest: string }) {
${route.error ? `  const router = useRouter();
  const retry = () => { void router.invalidate(); };
  return <RouteError {...{ error: publicRouteError(digest), reset: retry, retry, unstable_retry: retry }} />;` : `  return <p role="alert" data-error-digest={digest}>{ROUTE_FAILURE_MESSAGE}</p>;`}
}
`;
}

function deferredView(hasLoading: boolean, view: string): string {
  const awaiter = `<Await promise={Route.useLoaderData().result}>{(result) => <${view} result={result} />}</Await>`;
  return hasLoading ? `<Suspense fallback={<Pending />}>${awaiter}</Suspense>` : awaiter;
}

// Changes here need `npm run test:built` (registry access, ~80 s warm):
// source assertions cannot see Flight or HTML errors after status is committed.
function emitServerPage(route: PlannedRoute, ctx: EmitContext): string {
  const facts = ctx.facts(route.source);
  const imports = new Imports();
  const source = relativeImport(route.routeFile, route.source);
  imports.add(ROUTER_PACKAGE, "createFileRoute");
  imports.add(START_MODULES.start, "createServerFn");
  imports.add(START_MODULES.rsc, "renderServerComponent");
  imports.addDefault("Page", source);
  const props = nextProps(facts, route, importing(imports, ctx, route));
  // A synchronous guard can throw a redirect before returning its render tree.
  // Run it in the loader so the router sees the redirect rather than an RSC error.
  const called = mayBeAsync(facts) || facts.component.returnsNothing || facts.guards;
  const call = called
    ? `${importing(imports, ctx, route).settle()}(${facts.component.takesProps ? `Page(${props.text})` : "Page()"})`
    : facts.component.takesProps
      ? `<Page {...${props.text}} />`
      : "<Page />";
  const pending = Boolean(route.pending);
  const streamBoundary = pending || Boolean(route.outletSuspenseAncestor);
  const head = headOptions(
    facts,
    props.text,
    imports,
    source,
    ctx,
    route.routeFile,
    streamBoundary,
  );
  const options = boundaries(route, imports, ctx);
  const searchDeps = props.usesSearch || facts.metadata === "function";
  imports.add(ctx.support(route.routeFile, "route-work"), "finishBlockingFlight");
  let work = `
    const page = ${called ? "await " : ""}${call};
    const rendered = await finishBlockingFlight(() => renderServerComponent(page ?? null));
    ${head.setup}
    return { page: rendered${head.returned.map((r) => `, ${r}`).join("")} };
  `;
  // A not-found UI the browser can't render, on a route that doesn't stream: rendered on the
  // server and thrown from the loader as a 404 (a streaming route's is DeferredRouteResult's).
  const serverNotFound = streamBoundary ? null : ctx.serverNotFound;
  if (serverNotFound) {
    imports.add(ROUTER_PACKAGE, "isNotFound", "notFound", "DefaultGlobalNotFound");
    imports.add("react", "type ReactNode");
    imports.addDefault("Missing", relativeImport(route.routeFile, serverNotFound));
    work = `
    try {${work}} catch (error) {
      if (!isNotFound(error)) throw error;
      // Start's server-function notFound errors use plain JSON, not the Flight
      // transport. Return the view as a normal result and throw in the loader.
      return { missing: true as const, page: await renderServerComponent(<Missing />), head: undefined };
    }
  `;
    options.push({
      name: "notFoundComponent",
      value: "({ data }) => (data as { missingView?: ReactNode } | undefined)?.missingView ?? <DefaultGlobalNotFound />",
    });
  }
  const deferred = streamBoundary && !head.option;
  const bubbleMetadata = head.metadataResult && !pending && route.outletSuspenseAncestor;
  imports.add(ctx.support(route.routeFile, "route-work"), streamBoundary ? "recoverRouteWork" : "blockingRouteWork");
  if (streamBoundary) imports.add(ctx.support(route.routeFile, "route-result"), "DeferredRouteResult");
  if (bubbleMetadata) imports.add(ctx.support(route.routeFile, "route-result"), "BlockedMetadata");
  if (deferred) {
    imports.add(ROUTER_PACKAGE, "Await");
    if (pending) imports.add("react", "Suspense");
  }
  const handlerBody = streamBoundary
    ? `return recoverRouteWork(async () => {${work}}, ${deferred}, ${JSON.stringify(route.notFoundTarget)});`
    : `return blockingRouteWork(async () => {${work}}, ${JSON.stringify(route.notFoundTarget)});`;
  // The path the router matched, still encoded: Next.js's params are read from its segments (route-params.ts).
  const pathField = readsSegments(route) ? ", path: location.pathname" : "";
  const load = `loadPage({ data: { params: params as Record<string, string>${pathField}, search: ${searchDeps ? "deps.search as Record<string, unknown>" : "{}"} } })`;
  const loaderArgs = `({ params${pathField ? ", location" : ""}${searchDeps ? ", deps" : ""} })`;
  const loader = serverNotFound
    ? `async ${loaderArgs} => {
    const result = await ${load};
    const value = result;
    if (value && "missing" in value && value.missing) throw notFound({ data: { missingView: value.page }, routeId: ${JSON.stringify(route.id)} });
    return result;
  }`
    : `${loaderArgs} => ${deferred ? `({ result: ${load} })` : load}`;
  const renderResult = streamBoundary || head.metadataResult
    ? `${failureView(route, imports, ctx)}
function RenderPageResult({ result }: { result: Awaited<ReturnType<typeof loadPage>> }) {
  ${streamBoundary ? `if (result.ok === false) return <DeferredRouteResult failure={result.failure} error={(digest) => <PageFailure digest={digest} />}${route.notFound ? " missing={<NotFound />}" : ""} />;` : ""}
  const { page${head.metadataResult ? ", metadataFailure" : ""} } = ${streamBoundary ? "result.value" : "result"};
  ${bubbleMetadata ? `if (metadataFailure?.blocked) return <BlockedMetadata digest={metadataFailure.digest}><PageFailure digest={metadataFailure.digest} /></BlockedMetadata>;` : ""}
  ${head.metadataResult ? `if (metadataFailure) return <>{${pending ? "metadataFailure.blocked ? <Pending /> : " : ""}page}<PageFailure digest={metadataFailure.digest} /></>;` : ""}
  return page;
}
`
    : "";
  const body = `
${propsAlias(source, handlerBody)}
const loadPage = ${serverFn({ method: "GET", validator: `(data: { params: Record<string, string>; ${readsSegments(route) ? "path?: string; " : ""}search: Record<string, unknown> }) => data`, handler: renderHandler(`{${handlerBody}}`, imports, route, ctx) })};

${router().fileRouteStatement(route.id, [
  // beforeLoad before loader: TanStack Router infers the loader's context from it, in property order.
  ...options.filter(isBeforeLoad),
  ...(searchDeps
    ? [{ name: "loaderDeps", value: "({ search }) => ({ search })" } as const]
    : []),
  {
    name: "loader",
    value: loader,
  },
  ...(head.option ? [streamBoundary ? { ...head.option, value: "(ctx) => routeHead(ctx.loaderData?.ok ? ctx.loaderData.value.head : undefined, ctx)" } : head.option] : []),
  ...options.filter((option) => !isBeforeLoad(option)),
  { name: "component", value: "RouteComponent" },
])}
function RouteComponent() {
  ${deferred ? `return ${deferredView(pending, "RenderPageResult")};`
    : renderResult ? `return <RenderPageResult result={Route.useLoaderData()} />;`
    : `return Route.useLoaderData().page;`}
}${renderResult}
`;
  return imports.text(body) + body;
}

function emitClientPage(route: PlannedRoute, ctx: EmitContext): string {
  const facts = ctx.facts(route.source);
  const imports = new Imports();
  imports.add(ROUTER_PACKAGE, "createFileRoute");
  imports.addDefault("Page", relativeImport(route.routeFile, route.source));
  const options = [...boundaries(route, imports, ctx), ...clientImageHead(route, imports, ctx)];
  let component = "Page";
  let body = "";
  if (facts.component.takesProps) {
    imports.add("react", "useMemo");
    const props = nextProps(facts, route, importing(imports, ctx, route));
    const readsPath = props.text.includes("data.path");
    if (readsPath) imports.add(ROUTER_PACKAGE, "useLocation");
    component = "RouteComponent";
    body = `
type Props = (Parameters<typeof Page> extends [infer P, ...unknown[]] ? P : unknown) & Record<string, unknown>;

function RouteComponent() {
  const params = Route.useParams() as Record<string, string>;
${readsPath ? "  const path = useLocation({ select: (location) => location.pathname });\n" : ""}  const search = Route.useSearch() as Record<string, unknown>;
  const props = useMemo(() => {
    const data = { params, ${readsPath ? "path, " : ""}search };
    return ${props.text};
  }, [params, ${readsPath ? "path, " : ""}search]);
  return <Page {...(props as Props)} />;
}
`;
  }
  const text = `

${router().fileRouteStatement(route.id, [...options, { name: "component", value: component }])}${body}`;
  return imports.text(text) + text;
}

/**
 * Every layout route starts its beforeLoad with noPageNotFound (a guarded one before its guard): a URL
 * no page serves is Next.js's root 404 before any layout's loader runs. Without it, a URL nothing
 * matches below a layout that carries a not-found component (its ancestor's not-found.tsx) ran that
 * layout's and its ancestors' loaders and showed their shells around that not-found. The root's loader
 * still runs: the root 404 renders inside the root layout, as Next.js's does.
 */
const noPageBeforeLoad = [
  { note: "A URL no page serves is the root 404 before this layout loads, as in Next.js." },
  { name: "beforeLoad", value: "({ matches }) => {\n    noPageNotFound(matches);\n  }" },
] as const;

function isBeforeLoad(option: RouteOption): boolean {
  return "name" in option && option.name === "beforeLoad";
}

/** The head of a route with no metadata of its own where a layout guard's notFound() shows. */
function guardBoundaryHead(route: PlannedRoute, imports: Imports, ctx: EmitContext): RouteOption {
  imports.add(ctx.support(route.routeFile, "metadata"), "routeHead");
  return { name: "head", value: "(ctx) => routeHead(undefined, ctx)" };
}

/** A client route has no server loader, but file-based head tags need only URLs. */
function clientImageHead(route: PlannedRoute, imports: Imports, ctx: EmitContext): RouteOption[] {
  if (!ctx.fileImages) return [];
  imports.add(ctx.support(route.routeFile, "metadata"), "metadataToHead");
  const head = `metadataToHead(undefined, undefined, ${ctx.fileImages})`;
  return [{
    name: "head",
    value: ctx.fileImages.includes("data.params")
      ? `({ params }) => { const data = { params: params as Record<string, string> }; return ${head}; }`
      : `() => ${head}`,
  }];
}

function emitClientLayout(route: PlannedRoute, ctx: EmitContext): string {
  const facts = ctx.facts(route.source);
  const imports = new Imports();
  imports.add(ROUTER_PACKAGE, "createFileRoute", "Outlet");
  const source = relativeImport(route.routeFile, route.source);
  imports.addDefault("Layout", source);
  const imageHead = clientImageHead(route, imports, ctx);
  imports.add(ctx.support(route.routeFile, "no-page"), "noPageNotFound");
  const options = [...noPageBeforeLoad, ...boundaries(route, imports, ctx), ...(imageHead.length || !ctx.guardBoundary ? imageHead : [guardBoundaryHead(route, imports, ctx)])];
  let body = "";
  let component = "Layout";
  if (facts.component.takesProps) {
    component = "RouteComponent";
    imports.add("react", "useMemo");
    const slotFields = ctx.slots(route.source).map((slot) => `${JSON.stringify(slot)}: null`);
    const props = nextProps(facts, route, importing(imports, ctx, route), ["children: <Outlet />", ...slotFields]);
    const readsParams = props.text.includes("data.params");
    const readsPath = props.text.includes("data.path");
    if (readsPath) imports.add(ROUTER_PACKAGE, "useLocation");
    body = `
${propsAlias(source, props.text)}
function RouteComponent() {
${readsParams ? "  const params = Route.useParams() as Record<string, string>;\n" : ""}${readsPath ? "  const path = useLocation({ select: (location) => location.pathname });\n" : ""}  const props = useMemo(() => {
    ${readsParams ? `const data = { params${readsPath ? ", path" : ""} };\n    ` : ""}return ${props.text};
  }, [${readsParams ? `params${readsPath ? ", path" : ""}` : ""}]);
  return <Layout {...props} />;
}
`;
  }
  return `${imports.text(body)}

${router().fileRouteStatement(route.id, [...options, { name: "component", value: component }])}${body}`;
}

/** Only count a local React Suspense that wraps the outlet, not an unrelated
 * Suspense elsewhere in the layout (for example a progress indicator). */
function hasOutletSuspense(file: string): boolean {
  if (!/\.[cm]?[jt]sx?$/.test(file)) return false;
  const text = files.read(file);
  if (!text.includes("Suspense")) return false;
  const root = parse({ path: file, text }).root();
  const names = new Set<string>();
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    if (!/^["']react["']$/.test(statement.field("source")?.text() ?? "")) continue;
    for (const specifier of statement.findAll({ rule: { kind: "import_specifier" } })) {
      if (specifier.field("name")?.text() === "Suspense")
        names.add((specifier.field("alias") ?? specifier.field("name"))!.text());
    }
  }
  if (!names.size) return false;
  // Don't count a Suspense in a helper, an alternative branch, or a local
  // element that the layout never actually returns.
  const exported = root.children().find((node) =>
    node.kind() === "export_statement" && /^export\s+default\b/.test(node.text()),
  );
  const fn = exported?.field("declaration");
  if (fn?.kind() !== "function_declaration") return false;
  if (!fn.field("parameters")?.find({ rule: { kind: "shorthand_property_identifier_pattern", regex: "^children$" } })) return false;
  const body = fn.field("body");
  const returns = body?.findAll({ rule: { kind: "return_statement" } }) ?? [];
  if (returns.length !== 1 || returns[0]?.parent()?.id() !== body?.id()) return false;
  let element = returns[0]?.children().find((node) => node.isNamed());
  while (element?.kind() === "parenthesized_expression")
    element = element.children().find((node) => node.isNamed());
  const containsOutlet = (node: SgNode): boolean => node.children().some((child) => {
    if (child.kind() === "jsx_expression") return /^\{\s*children\s*\}$/.test(child.text());
    return child.kind() === "jsx_element" &&
      /^[a-z][\w:-]*$/.test(child.field("open_tag")?.field("name")?.text() ?? "") &&
      containsOutlet(child);
  });
  return Boolean(element?.kind() === "jsx_element" &&
    names.has(element.field("open_tag")?.field("name")?.text() ?? "") &&
    containsOutlet(element));
}

function emitServerLayout(route: PlannedRoute, ctx: EmitContext): string {
  const facts = ctx.facts(route.source);
  const imports = new Imports();
  const source = relativeImport(route.routeFile, route.source);
  imports.add(ROUTER_PACKAGE, "createFileRoute", "Outlet");
  imports.add(START_MODULES.start, "createServerFn");
  imports.add(
    START_MODULES.rsc,
    "CompositeComponent",
    "createCompositeComponent",
  );
  imports.addDefault("Layout", source);
  const slotFields = ctx.slots(route.source).map((slot) => `${JSON.stringify(slot)}: null`);
  const guardProps = nextProps(facts, route, importing(imports, ctx, route), [
    "children: null",
    ...slotFields,
  ]);
  const renderProps = nextProps(facts, route, importing(imports, ctx, route), [
    "children: props.children",
    ...slotFields,
  ]);
  const pending = Boolean(route.pending);
  const streamBoundary = pending || Boolean(route.outletSuspenseAncestor);
  const fallback = route.metadataPending && route.metadataPending !== route.pending ? "MetadataPending" : pending ? "Pending" : null;
  const explicitOutlet = facts.metadata === "function" && hasOutletSuspense(route.source);
  const head = headOptions(
    facts,
    guardProps.text,
    imports,
    source,
    ctx,
    route.routeFile,
    Boolean(fallback) || explicitOutlet || streamBoundary,
  );
  const options = boundaries(route, imports, ctx);
  if (explicitOutlet) imports.add(ctx.support(route.routeFile, "route-work"), "metadataOutletFallback");
  if (head.metadataResult && fallback === "MetadataPending" && route.metadataPending)
    imports.addDefault(fallback, relativeImport(route.routeFile, route.metadataPending));
  const deferred = streamBoundary && !head.option;
  const bubbleMetadata = head.metadataResult && !fallback && !explicitOutlet && route.outletSuspenseAncestor;
  if (bubbleMetadata) imports.add(ctx.support(route.routeFile, "route-result"), "BlockedMetadata");
  if (deferred) {
    imports.add(ROUTER_PACKAGE, "Await");
    if (pending) imports.add("react", "Suspense");
  }
  if (streamBoundary) {
    imports.add(ctx.support(route.routeFile, "route-work"), "recoverRouteWork");
    imports.add(ctx.support(route.routeFile, "route-result"), "DeferredRouteResult");
  } else imports.add(ctx.support(route.routeFile, "route-work"), "blockingRouteWork");
  imports.add(ctx.support(route.routeFile, "route-work"), "finishBlockingFlight");
  const input = `(data: { params: Record<string, string>${readsSegments(route) ? "; path?: string" : ""} }) => data`;
  const guardHead = head.option ? `
        // Next.js shows the throwing layout's metadata on its 404; routeHead() puts it on the
        // match that shows the not-found. Its children don't run.
        try {
          ${head.setup}
          const value = { ${head.returned.join(", ")} };
          error.data = { notFoundHead: value.head };
        } catch { /* Metadata failure does not change the original 404. */ }` : "";
  const pathField = readsSegments(route) ? ", path: location.pathname" : "";
  const loaderArgs = pathField ? "({ params, location })" : "({ params })";
  const guardBody = facts.guards
    ? `
    try {
      await ${importing(imports, ctx, route).settle()}(Layout(${facts.component.takesProps ? guardProps.text : ""}));
    } catch (error) {
      if (isNotFound(error) && !error.routeId) {
        error.routeId = ${JSON.stringify(route.notFoundTarget)};${guardHead}
      }
      throw error;
    }
    return null;
  `
    : "";
  if (facts.guards) imports.add(ROUTER_PACKAGE, "isNotFound");
  imports.add(ctx.support(route.routeFile, "no-page"), "noPageNotFound");
  const guard = facts.guards
    ? `
// Run a direct layout guard before its children load. Nested signals are also checked in Flight,
// but only after the actual layout starts rendering.
const guardLayout = ${serverFn({ method: "GET", validator: input, handler: renderHandler(`{${guardBody}}`, imports, route, ctx) })};
`
    : "";
  const layoutCall = `Layout(${facts.component.takesProps ? renderProps.text : ""})`;
  const useOutletFallback = explicitOutlet && facts.component.takesProps;
  const renderLayout = useOutletFallback
    ? `async (props: { children?: ReactNode }) => {
      const outlet = props.children;
      const layout = await ${layoutCall.replace("children: props.children", "children: outlet")};
      return metadataResult.ok === false && metadataResult.failure.blocked ? metadataOutletFallback(layout, outlet) : layout;
    }`
    : `${facts.component.takesProps ? "(props: { children?: ReactNode })" : "()"} => ${layoutCall}`;
  const value = `({
    layout: await finishBlockingFlight(() => createCompositeComponent(${renderLayout})),${head.returned.map((r) => `\n    ${r},`).join("")}
  })`;
  const work = `async () => {${head.setup} return ${value}; }`;
  const loadBody = streamBoundary ? `recoverRouteWork(${work}, ${deferred}, ${JSON.stringify(route.notFoundTarget)})`
    : `blockingRouteWork(${work}, ${JSON.stringify(route.notFoundTarget)})`;
  const metadataOutlet = fallback && !pending ? `<${fallback} />` : explicitOutlet && !pending ? "null" : "<Outlet />";
  const render = useOutletFallback ? `(
    <>
      <CompositeComponent src={data.layout}>
        {data.metadataFailure?.blocked ? null : <Outlet />}
      </CompositeComponent>
      {data.metadataFailure ? <PageFailure digest={data.metadataFailure.digest} /> : null}
    </>
  )` : `(
    <CompositeComponent src={${streamBoundary || head.metadataResult ? "data.layout" : "Route.useLoaderData().layout"}}>
      ${head.metadataResult ? `{data.metadataFailure
        ? <>{data.metadataFailure.blocked ? ${metadataOutlet} : <Outlet />}<PageFailure digest={data.metadataFailure.digest} /></>
        : <Outlet />}` : "<Outlet />"}
    </CompositeComponent>
  )`;
  const renderResult = streamBoundary || head.metadataResult ? `${failureView(route, imports, ctx)}
function RenderLayoutResult({ result }: { result: Awaited<ReturnType<typeof loadLayout>> }) {
  ${streamBoundary ? `if (result.ok === false) return <DeferredRouteResult failure={result.failure} error={(digest) => <PageFailure digest={digest} />}${route.notFound ? " missing={<NotFound />}" : ""} />;` : ""}
  const data = ${streamBoundary ? "result.value" : "result"};
  ${bubbleMetadata ? `if (data.metadataFailure?.blocked) return <BlockedMetadata digest={data.metadataFailure.digest}><PageFailure digest={data.metadataFailure.digest} /></BlockedMetadata>;` : ""}
  ${head.metadataResult && pending ? `if (data.metadataFailure?.blocked) return <><Pending /><PageFailure digest={data.metadataFailure.digest} /></>;` : ""}
  return ${render};
}
` : "";
  const load = `loadLayout({ data: { params: params as Record<string, string>${pathField} } })`;
  const slice = ctx.documentSlice;
  if (slice) imports.add(source, DOCUMENT_ATTRIBUTES);
  if (slice) imports.add(ctx.support(route.routeFile, "route-work"), "documentAttributesWork");
  const attributesCall = slice ? `documentAttributesWork(() => ${DOCUMENT_ATTRIBUTES}(${slice.takesProps ? guardProps.text : ""}))` : "";
  const documentAttributes = slice ? `
// The <html> and <body> attributes this layout computes as it renders, for the document (src/routes/__root.tsx).
const loadDocumentAttributes = ${serverFn({ method: "GET", validator: input, handler: renderHandler(attributesCall, imports, route, ctx) })};
` : "";
  const attributesLoad = `loadDocumentAttributes({ data: { params: params as Record<string, string>${pathField} } })`;
  const guardCall = `guardLayout({ data: { params: params as Record<string, string>${pathField} } })`;
  const body = `
${propsAlias(source, guard + loadBody + attributesCall)}${guard}${documentAttributes}
const loadLayout = ${serverFn({ method: "GET", validator: input, handler: renderHandler(loadBody, imports, route, ctx) })};

${router().fileRouteStatement(route.id, [
  ...(slice
    ? [
        { note: "A URL with no page under this layout is the root 404 before the guard or the document attributes run, as in Next.js." },
        { name: "beforeLoad", value: `async ({ params${pathField ? ", location" : ""}, matches }) => {\n    noPageNotFound(matches);${facts.guards ? `\n    await ${guardCall};` : ""}\n    return { documentAttributes: await ${attributesLoad} };\n  }` } as const,
      ]
    : (facts.guards
    ? [
        {
          note: "A URL with no page under this layout is the root 404 before the guard runs, as in Next.js.",
        },
        {
          name: "beforeLoad",
          value:
            `({ params${pathField ? ", location" : ""}, matches }) => {\n    noPageNotFound(matches);\n    return guardLayout({ data: { params: params as Record<string, string>${pathField} } });\n  }`,
        } as const,
      ]
    : noPageBeforeLoad)),
  {
    name: "loader",
    value: `${loaderArgs} => ${deferred ? `({ result: ${load} })` : load}`,
  },
  {
    note: "Like a Next.js layout, it keeps its rendered tree across navigations; router.invalidate() reloads it.",
  },
  { name: "staleTime", value: "Infinity" },
  ...(head.option ? [streamBoundary ? { ...head.option, value: "(ctx) => routeHead(ctx.loaderData?.ok ? ctx.loaderData.value.head : undefined, ctx)" } : head.option]
    : ctx.guardBoundary ? [guardBoundaryHead(route, imports, ctx)] : []),
  ...options,
  { name: "component", value: "RouteComponent" },
])}
function RouteComponent() {
  ${deferred ? `return ${deferredView(pending, "RenderLayoutResult")};`
    : renderResult ? "return <RenderLayoutResult result={Route.useLoaderData()} />;"
    : `return ${render};`}
}${renderResult}
`;
  return `${facts.component.takesProps ? 'import type { ReactNode } from "react";\n' : ""}${imports.text(body)}${body}`;
}

function emitHandler(route: PlannedRoute, ctx: EmitContext): string {
  const facts = ctx.facts(route.source);
  if (!facts.handlers.length)
    throw new Error(
      `${route.source}: a route handler that exports no HTTP method`,
    );
  const imports = new Imports();
  imports.add(ROUTER_PACKAGE, "createFileRoute");
  imports.add(ctx.support(route.routeFile, "next/server"), "appRouteResponse");
  const usesParams = route.params.length > 0;
  const handlers: (readonly [string, string])[] = facts.handlers.map(({ method, arity }) => {
    const args =
      arity === 0
        ? ""
        : arity === 1 || (arity === null && !usesParams)
          ? "toNextRequest(request)"
          // The app may narrow incoming URL strings to a union. Next still passed the
          // raw values; assert the context type without filtering or fabricating params.
          : `toNextRequest(request), { params: ${importing(imports, ctx, route).syncable()}(${importing(imports, ctx, route).params("params", "pathname", "handler")}) }${arity === null ? "" : ` as unknown as Parameters<typeof ${method}>[1]`}`;
    const needsParams = args.includes("params");
    const callee =
      arity === null
        ? `(${method} as (...args: unknown[]) => Response | Promise<Response>)`
        : method;
    const fields = [
      args.includes("request") ? "request" : "",
      needsParams ? "params" : "",
      // The path the router matched, still encoded (Start's handler context): route-params.ts reads Next.js's items from it.
      needsParams && readsSegments(route) ? "pathname" : "",
    ].filter(Boolean);
    return [
      method,
      `(${fields.length ? `{ ${fields.join(", ")} }` : ""}) => appRouteResponse(async () => { const { ${method} } = await loadHandler(); return ${callee}(${args}); })`,
    ] as const;
  });
  if (handlers.some(([, handler]) => handler.includes("toNextRequest(")))
    imports.add(ctx.support(route.routeFile, "next/server"), "toNextRequest");
  // What Next.js answers for the methods a route.ts doesn't export (autoImplementMethods in
  // next/dist/server/route-modules/app-route/helpers/auto-implement-methods.js): OPTIONS is a 204
  // with Allow, HEAD runs GET (Start does that itself), and any other method is an empty 405.
  // Without them Start falls through to the page router and renders HTML with a 200.
  const exported = new Set(handlers.map(([method]) => method));
  const allow = [
    "OPTIONS",
    ...exported,
    ...(exported.has("GET") && !exported.has("HEAD") ? ["HEAD"] : []),
  ];
  for (const method of ["GET", "HEAD", "OPTIONS", "POST", "PUT", "DELETE", "PATCH"]) {
    if (exported.has(method) || (method === "HEAD" && exported.has("GET"))) continue;
    handlers.push([
      method,
      method === "OPTIONS"
        ? `() => new Response(null, { status: 204, headers: { Allow: ${JSON.stringify([...new Set(allow)].sort().join(", "))} } })`
        : "() => new Response(null, { status: 405 })",
    ] as const);
  }
  // `[...slug]` needs at least one segment in Next.js, which answers `/files` with a 404; TanStack's `$` matches it.
  const guarded = route.params.some((p) => p.from === "splat")
    ? handlers.map(([method, handler]) => {
        const [, fields = "", call = ""] =
          /^\((?:\{ ([^}]*) \})?\) => ([\s\S]*)$/.exec(handler) ?? [];
        const names = new Set([...fields.split(", ").filter(Boolean), "params"]);
        return [
          method,
          `({ ${[...names].join(", ")} }) => (params._splat ? ${call} : new Response("Not Found", { status: 404 }))`,
        ] as const;
      })
    : handlers;
  const body = `

${rscHandlerLoader(route.routeFile, route.source)}

${router().fileRouteStatement(route.id, [{ name: "server", value: start().serverHandlersOption(guarded) }])}`;
  return imports.text(body) + body;
}

interface RootParts {
  /** Edits to the root layout: <html> and <body> unwrapped, global CSS imports moved out. */
  edits: CommitChange[];
  /** With a `document` layout: the edits to it (its <html> and <body> unwrapped, imports only they used). */
  documentEdits: CommitChange[];
  routeText: string;
  /** <html>/<body> attributes the document couldn't be given. */
  flagged: Flag[];
}

interface Shell {
  element: SgNode;
  attributes: string;
  /** Attributes that read values the layout computes as it renders, which the document can't read. */
  dropped: string[];
}

/** next/font's stylesheet for the root route: fonts.css relative to the route file, and the Google Fonts URL. */
interface RootFonts {
  css: string;
  google: string | null;
}

/**
 * The root layout as Start's root route: its `<html>` and `<body>` become the document shell, and the
 * rest stays a server component the root route renders around its children.
 */
function migrateRoot(
  layout: SgNode,
  route: PlannedRoute,
  facts: RouteModuleFacts,
  support: (from: string, module: string) => string,
  fonts?: RootFonts,
  fileImages?: string,
  document?: { layout: SgNode; source: string },
  attributes?: { slice: DocumentSlice | null; why: string | null },
): RootParts {
  const edits: CommitChange[] = [];
  // The file that renders <html> and <body>: the root layout, or the one layout below it that does.
  const shellLayout = document?.layout ?? layout;
  const shellRoute = document ? { ...route, source: document.source } : route;
  const shellEdits: CommitChange[] = document ? [] : edits;
  const { rootGetters, html, body } = documentShell(layout, route, shellLayout);
  if (!html || !body)
    throw new Error(
      `${shellRoute.source}: the root layout renders no <html> and <body>`,
    );
  const slice = attributes?.slice ?? null;
  const flagged: Flag[] = attributes?.why ? [{
    file: shellRoute.source,
    line: html.element.range().start.line + 1,
    why: `${[...html.dropped.map((a) => `<html ${a}>`), ...body.dropped.map((a) => `<body ${a}>`)].join(", ")} isn't carried to the document in src/routes/__root.tsx: the layout computes it as it renders, and ${attributes.why}. Set it in RootDocument there`,
  }] : [];
  if (slice) {
    const last = shellLayout.children().filter((node) => node.isNamed()).at(-1);
    if (last) shellEdits.push(insertAfter(last, slice.functionText));
  }
  const innerOf = (element: SgNode) =>
    element
      .children()
      .filter(
        (c) =>
          c.kind() !== "jsx_opening_element" &&
          c.kind() !== "jsx_closing_element",
      )
      .map((c) => c.text())
      .join("");
  let content = innerOf(html.element).replace(
    body.element.text(),
    `<>${innerOf(body.element)}</>`,
  );
  for (const head of html.element.findAll({
    rule: {
      kind: "jsx_element",
      has: {
        kind: "jsx_opening_element",
        has: { field: "name", regex: "^head$" },
      },
    },
  })) {
    // The document's <head> is the root route's (<HeadContent />). What the layout put in its <head>
    // stays where it was rendered: React 19 hoists <title>, <meta> and <link> to the head, and a
    // script (JSON-LD, say) works from the body.
    const inner = innerOf(head);
    content = content.replace(head.text(), inner.trim() ? `<>${inner}</>` : "");
  }
  // <html> that held only <body> leaves one fragment, not one inside another (a lint error).
  const only = /^<>([\s\S]*)<\/>$/.exec(content.trim());
  shellEdits.push(
    replace(
      html.element,
      only && !/<\/?>/.test(only[1]!) ? content.trim() : `<>${content}</>`,
    ),
  );

  const used = new Set([
    ...identifiersIn(html.attributes),
    ...identifiersIn(body.attributes),
  ]);
  const declarations = topLevelDeclarations(shellLayout);
  const copiedDeclarations: string[] = [];
  for (let grew = true; grew; ) {
    grew = false;
    for (const declaration of declarations) {
      if (
        copiedDeclarations.includes(declaration.text) ||
        !declaration.names.some((n) => used.has(n))
      )
        continue;
      copiedDeclarations.push(declaration.text);
      for (const name of identifiersIn(declaration.text)) used.add(name);
      grew = true;
    }
  }
  const declarationOrder = declarations
    .map((d) => d.text)
    .filter((t) => copiedDeclarations.includes(t));
  let rest = shellLayout.text().replace(html.element.text(), content);
  const movable = declarations.filter(
    (d) => copiedDeclarations.includes(d.text) && !d.exported,
  );
  const without = movable.reduce((text, d) => text.replace(d.text, ""), rest);
  for (const declaration of movable) {
    if (
      declaration.names.some((n) =>
        new RegExp(`\\b${n.replace(/\$/g, "\\$")}\\b`).test(without),
      )
    )
      continue;
    shellEdits.push(remove(declaration.node));
    rest = rest.replace(declaration.text, "");
  }
  const remaining = shellLayout
    .findAll({ rule: { kind: "import_statement" } })
    .reduce((text, statement) => text.replace(statement.text(), ""), rest);
  const copied: string[] = [];
  const css: { name: string; from: string }[] = [];
  const importsOf = (file: SgNode, from: PlannedRoute, fileEdits: CommitChange[]) =>
    file.findAll({ rule: { kind: "import_statement" } }).map((statement) => ({ statement, from, fileEdits }));
  for (const { statement, from, fileEdits } of [
    ...(document ? importsOf(layout, route, edits) : []),
    ...importsOf(shellLayout, shellRoute, shellEdits),
  ]) {
    const source = statement.field("source")?.text().slice(1, -1) ?? "";
    // The shell uses Router's params, not the server-only getters used by
    // the layout body. Don't copy a same-named getter into the shell.
    if (rootGetters.size && source.replace(/\.js$/, "") === ROOT_PARAMS_MODULE) continue;
    const clause = statement
      .children()
      .find((c) => c.kind() === "import_clause");
    if (!clause && /\.(css|scss|sass|less)$/.test(source)) {
      css.push({ name: `css${css.length}`, from: rebase(source, from) });
      fileEdits.push(remove(statement));
      continue;
    }
    if (from !== shellRoute) continue;
    const names = localNames(statement);
    const wanted = names.filter((n) => used.has(n));
    if (!wanted.length || statement.text().startsWith("import type")) continue;
    copied.push(namedOrDefault(statement, wanted, rebase(source, shellRoute)));
    const kept = names.filter(
      (n) =>
        !wanted.includes(n) ||
        new RegExp(`\\b${n.replace(/\$/g, "\\$")}\\b`).test(remaining),
    );
    if (!kept.length) shellEdits.push(remove(statement));
    else if (kept.length < names.length)
      shellEdits.push(
        replace(
          statement,
          namedOrDefault(
            statement,
            kept,
            mappedSpecifier(
              shellRoute.source,
              source,
              route.routeFile.replace(/\/routes\/.*$/, "/start"),
            ) ?? source,
          ),
        ),
      );
  }

  const layoutImport = relativeImport(route.routeFile, route.source);
  const named: string[] = [];
  let metadata = "undefined";
  let viewport = "undefined";
  if (facts.metadata === "value") {
    named.push("metadata");
    metadata = "metadata";
  }
  if (facts.metadata === "function") {
    named.push("generateMetadata");
    metadata =
      "await (generateMetadata as (...args: unknown[]) => ReturnType<typeof generateMetadata>)({}, undefined)";
  }
  if (facts.viewport === "value") {
    named.push("viewport");
    viewport = "viewport";
  }
  if (facts.viewport === "function") {
    named.push("generateViewport");
    viewport =
      "await (generateViewport as (...args: unknown[]) => ReturnType<typeof generateViewport>)({})";
  }
  const documentEdits = document ? shellEdits : [];
  if (route.nestedRoot)
    return {
      edits,
      documentEdits,
      flagged,
      routeText: nestedRootText(route, html, body, {
        css,
        fonts,
        copied,
        declarationOrder,
        navigationImport: support(route.routeFile, "client-navigation"),
        slice,
        metadataImport: support(route.routeFile, "metadata"),
      }),
    };
  // The root layout renders the document itself: its route computes the attributes (a layout below it does in its own route).
  const ownSlice = slice && !document ? slice : null;
  if (ownSlice) named.push(DOCUMENT_ATTRIBUTES);
  const returned = [
    `head: metadataToHead(${metadata}, ${viewport}${fileImages ? `, ${fileImages}` : ""})`,
  ];
  const notFound = route.notFound
    ? `import NotFound from ${JSON.stringify(relativeImport(route.routeFile, route.notFound))};\n`
    : "";
  const routeText = `import type { ${slice ? "ComponentProps, " : ""}ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts${slice ? ", useMatches" : ""} } from "${ROUTER_PACKAGE}";
import { createServerFn } from "${START_MODULES.start}";
import { CompositeComponent, createCompositeComponent } from "${START_MODULES.rsc}";
import RootLayout${named.length ? `, { ${named.join(", ")} }` : ""} from ${JSON.stringify(layoutImport)};
${notFound}import { DEFAULT_VIEWPORT, metadataToHead, routeHead } from ${JSON.stringify(support(route.routeFile, "metadata"))};
import { NavigationError } from ${JSON.stringify(support(route.routeFile, "client-navigation"))};
import { blockingRouteWork, ${ownSlice ? "documentAttributesWork, " : ""}finishBlockingFlight } from ${JSON.stringify(support(route.routeFile, "route-work"))};
${css.map((c) => `import ${c.name} from ${JSON.stringify(`${c.from}?url`)};`).join("\n")}
${fonts ? `import nextFonts from ${JSON.stringify(`${fonts.css}?url`)};\n` : ""}${copied.join("\n")}
${declarationOrder.length ? `\n${declarationOrder.join("\n\n")}\n` : ""}
const loadRoot = ${serverFn({ method: "GET", handler: `async () => blockingRouteWork(async () => ({\n  layout: await finishBlockingFlight(() => createCompositeComponent((props: { children?: ReactNode }) => RootLayout({ children: props.children }))),${returned.map((r) => `\n  ${r},`).join("")}\n}))` })};
${ownSlice ? `
// The <html> and <body> attributes the root layout computes as it renders.
const loadDocumentAttributes = ${serverFn({ method: "GET", handler: `async () => documentAttributesWork(() => ${DOCUMENT_ATTRIBUTES}(${ownSlice.takesProps ? "{ children: null }" : ""}))` })};
` : ""}
export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
${ownSlice ? "  beforeLoad: async () => ({ documentAttributes: await loadDocumentAttributes() }),\n" : ""}  loader: () => loadRoot(),
  staleTime: Infinity,
  head: ({ loaderData, matches, match }) => {
    // routeHead adds a layout guard's metadata when its notFound() shows here.
    const head = routeHead(loaderData?.head, { matches, match });
    // The root shows a 404 as _notFound (status stays "success"): an unmatched URL, or a notFound() for the root.
    const notFound = matches.some((entry) => entry.status === "notFound" || entry._notFound);
    return {
      meta: [{ charSet: "utf-8" }, ...(head.meta.some((entry) => entry.name === "viewport") ? [] : [DEFAULT_VIEWPORT]), ...head.meta, ...(notFound ? [{ name: "robots", content: "noindex" }] : [])],
      links: [${[...css.map((c) => `{ rel: "stylesheet", href: ${c.name} }`), ...fontLinks(fonts)].map((l) => `${l}, `).join("")}...head.links],
    };
  },
  shellComponent: RootDocument,
  component: RootComponent,
  errorComponent: typeof document === "undefined" ? undefined : NavigationError,
${route.notFound ? "  notFoundComponent: NotFound,\n" : ""}});

${slice ? DOCUMENT_ATTRIBUTES_READER : droppedNote(html, body)}function RootDocument({ children }: { children: ReactNode }) {
${slice ? "  const documentAttributes = useMatches({ select: documentAttributesOf });\n" : ""}  return (
    <html${html.attributes}${slice ? " {...documentAttributes.html}" : ""}>
      <head>
        <HeadContent />
      </head>
      <body${body.attributes}${slice ? " {...documentAttributes.body}" : ""}>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return (
    <CompositeComponent src={Route.useLoaderData().layout}>
      <Outlet />
    </CompositeComponent>
  );
}
`;
  return { edits, documentEdits, routeText, flagged };
}

/**
 * The root route when Next.js's root layout sits under a segment (`app/[locale]/layout.tsx`): the
 * layout stays a layout route, and the root renders the document with its <html> and <body>
 * attributes. Route params they read (`lang={locale}`) come from the matched route's params.
 */
function nestedRootText(
  route: PlannedRoute,
  html: Shell,
  body: Shell,
  {
    css,
    fonts,
    copied,
    declarationOrder,
    navigationImport,
    slice,
    metadataImport,
  }: {
    css: { name: string; from: string }[];
    fonts?: RootFonts;
    copied: string[];
    declarationOrder: string[];
    navigationImport: string;
    /** The attributes the layout computes, read from its route's beforeLoad. */
    slice: DocumentSlice | null;
    metadataImport: string;
  },
): string {
  const readByDocument = new Set([
    ...identifiersIn(html.attributes),
    ...identifiersIn(body.attributes),
  ]);
  const params = route.params
    .map((p) => p.name)
    .filter((name) => readByDocument.has(name) && /^[A-Za-z_$][\w$]*$/.test(name));
  const links = [
    ...css.map((c) => `{ rel: "stylesheet", href: ${c.name} }`),
    ...fontLinks(fonts),
  ];
  return `import type { ${slice ? "ComponentProps, " : ""}ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts${slice ? ", useMatches" : ""}${params.length ? ", useParams" : ""} } from "${ROUTER_PACKAGE}";
import { NavigationError } from ${JSON.stringify(navigationImport)};
import { routeHead } from ${JSON.stringify(metadataImport)};
${css.map((c) => `import ${c.name} from ${JSON.stringify(`${c.from}?url`)};`).join("\n")}
${fonts ? `import nextFonts from ${JSON.stringify(`${fonts.css}?url`)};\n` : ""}${copied.join("\n")}
${declarationOrder.length ? `\n${declarationOrder.join("\n\n")}\n` : ""}
// Next.js's root layout is ${route.source}; it renders under this route, without <html> and <body>.
export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ matches, match }) => {
    // routeHead adds a layout guard's metadata when its notFound() shows here.
    const head = routeHead(undefined, { matches, match });
    // The root shows a 404 as _notFound (status stays "success"): an unmatched URL, or a notFound() for the root.
    const notFound = matches.some((entry) => entry.status === "notFound" || entry._notFound);
    return {
      meta: [{ charSet: "utf-8" }, { name: "viewport", content: "width=device-width, initial-scale=1" }, ...head.meta, ...(notFound ? [{ name: "robots", content: "noindex" }] : [])],
      links: [${[...links, "...head.links"].join(", ")}],
    };
  },
  shellComponent: RootDocument,
  component: () => <Outlet />,
  errorComponent: typeof document === "undefined" ? undefined : NavigationError,
});

${slice ? DOCUMENT_ATTRIBUTES_READER : droppedNote(html, body)}function RootDocument({ children }: { children: ReactNode }) {
${params.length ? `  const { ${params.join(", ")} } = useParams({ strict: false }) as Record<string, string>;\n` : ""}${slice ? "  const documentAttributes = useMatches({ select: documentAttributesOf });\n" : ""}  return (
    <html${html.attributes}${slice ? " {...documentAttributes.html}" : ""}>
      <head>
        <HeadContent />
      </head>
      <body${body.attributes}${slice ? " {...documentAttributes.body}" : ""}>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
`;
}

function fontLinks(fonts: RootFonts | undefined): string[] {
  if (!fonts) return [];
  const google = fonts.google
    ? [
        `{ rel: "preconnect", href: "https://fonts.googleapis.com" }`,
        `{ rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" }`,
        `{ rel: "stylesheet", href: ${JSON.stringify(fonts.google)} }`,
      ]
    : [];
  return [...google, `{ rel: "stylesheet", href: nextFonts }`];
}

interface Declaration {
  node: SgNode;
  names: string[];
  text: string;
  exported: boolean;
}

/** The module's own variable, function and class declarations (exported or not), with the names each declares. */
function topLevelDeclarations(root: SgNode): Declaration[] {
  const out: Declaration[] = [];
  for (const child of root.children()) {
    const exported = child.kind() === "export_statement";
    const node = exported ? child.field("declaration") : child;
    if (!node || child.text().startsWith("export default")) continue;
    if (
      node.kind() === "lexical_declaration" ||
      node.kind() === "variable_declaration"
    ) {
      const names = node
        .findAll({ rule: { kind: "variable_declarator" } })
        .map((d) => d.field("name")?.text() ?? "");
      out.push({ node: child, names, text: node.text(), exported });
    } else if (
      node.kind() === "function_declaration" ||
      node.kind() === "class_declaration"
    ) {
      out.push({
        node: child,
        names: [node.field("name")?.text() ?? ""],
        text: node.text(),
        exported,
      });
    }
  }
  return out;
}

/** The names an import statement binds in the module. */
function localNames(statement: SgNode): string[] {
  const clause = statement.children().find((c) => c.kind() === "import_clause");
  if (!clause) return [];
  const names = clause
    .children()
    .filter((c) => c.kind() === "identifier")
    .map((c) => c.text());
  const namespace = clause
    .find({ rule: { kind: "namespace_import" } })
    ?.find({ rule: { kind: "identifier" } })
    ?.text();
  if (namespace) names.push(namespace);
  for (const specifier of clause.findAll({
    rule: { kind: "import_specifier" },
  }))
    names.push((specifier.field("alias") ?? specifier.field("name"))!.text());
  return names;
}

function shellElement(
  root: SgNode,
  tag: string,
  renderLocals: Set<string>,
  rootGetters: ReadonlyMap<string, string>,
): Shell | null {
  const element = root.find({
    rule: {
      kind: "jsx_element",
      has: {
        kind: "jsx_opening_element",
        has: { field: "name", regex: `^${tag}$` },
      },
    },
  });
  if (!element) return null;
  const opening = element
    .children()
    .find((c) => c.kind() === "jsx_opening_element")!;
  const kept: string[] = [];
  const dropped: string[] = [];
  for (const attribute of opening
    .children()
    .filter(
      (c) => c.kind() === "jsx_attribute" || c.kind() === "jsx_expression",
    )) {
    const value =
      attribute.kind() === "jsx_attribute"
        ? (attribute
            .children()
            .find((c) => c.kind() === "jsx_expression")
            ?.text() ?? "")
        : attribute.text();
    const getter = /^\{\s*await\s+([A-Za-z_$][\w$]*)\s*\(\s*\)\s*\}$/.exec(value)?.[1];
    const param = getter && !renderLocals.has(getter) ? rootGetters.get(getter) : undefined;
    if (param) {
      kept.push(attribute.text().replace(value, `{${param}}`));
      continue;
    }
    // RootDocument renders synchronously: an awaited value (`lang={await getLocale()}`) is the layout's to compute.
    if (/\bawait\b/.test(value)) {
      dropped.push(attribute.text());
      continue;
    }
    (identifiersIn(value).some((name) => renderLocals.has(name))
      ? dropped
      : kept
    ).push(attribute.text());
  }
  return { element, attributes: kept.map((a) => ` ${a}`).join(""), dropped };
}

/** The <html> and <body> of the layout that renders the document, and what they read. */
function documentShell(layout: SgNode, route: PlannedRoute, shellLayout: SgNode) {
  const params = new Set(route.params.map((p) => p.name));
  const rootGetters = new Map(
    (route.nestedRoot ? [ROOT_PARAMS_MODULE, `${ROOT_PARAMS_MODULE}.js`] : [])
      .flatMap(specifier => importedFrom(layout, specifier))
      .flatMap(({ names }) => [...names])
      .filter(([name]) => params.has(name))
      .map(([name, binding]) => [binding.text(), name]),
  );
  const renderLocals = new Set(
    shellLayout
      .findAll({
        rule: {
          kind: "variable_declarator",
          inside: { kind: "statement_block", stopBy: "end" },
        },
      })
      .flatMap((d) => identifiersIn(d.field("name")?.text() ?? ""))
      .filter((name) => !params.has(name)),
  );
  return {
    rootGetters,
    renderLocals,
    html: shellElement(shellLayout, "html", renderLocals, rootGetters),
    body: shellElement(shellLayout, "body", renderLocals, rootGetters),
  };
}

/** The function a document layout gets: the <html> and <body> attributes it computes as it renders. */
const DOCUMENT_ATTRIBUTES = "nextToStartDocumentAttributes";

/**
 * The <html> and <body> attributes the layout computes as it renders (`lang={hrefLang}` after
 * `const { hrefLang } = await getLocale()…`), sliced into an exported function of the layout module
 * that repeats the statements computing them, so the shell route's beforeLoad can run it on the
 * server for the document. Only top-level declarations and expression statements before the return
 * that renders <html>, none reading children or rendering JSX; else `why` says what stops it.
 */
interface DocumentSlice {
  /** The exported function, appended to the layout module. */
  functionText: string;
  /** Whether it takes the layout's props (so the caller passes them). */
  takesProps: boolean;
}

function documentSlice(layout: SgNode, html: Shell, body: Shell, renderLocals: ReadonlySet<string>): { slice: DocumentSlice | null; why: string | null } {
  const dropped = [
    ...html.dropped.map((attribute) => ({ tag: "html" as const, attribute })),
    ...body.dropped.map((attribute) => ({ tag: "body" as const, attribute })),
  ];
  if (!dropped.length) return { slice: null, why: null };
  const fail = (why: string) => ({ slice: null, why });
  const functionKinds = ["arrow_function", "function_declaration", "function_expression", "function"];
  const fn = html.element.ancestors().find((node) => functionKinds.includes(String(node.kind())));
  const block = fn?.field("body");
  if (!fn || block?.kind() !== "statement_block") return fail("the layout's <html> isn't returned from a function body");
  const returned = html.element.ancestors().find((node) => node.kind() === "return_statement" && node.parent()?.id() === block.id());
  if (!returned) return fail("the layout renders <html> inside nested code");
  if (localDeclarationNames(layout).has(DOCUMENT_ATTRIBUTES)) return fail(`the layout module already declares ${DOCUMENT_ATTRIBUTES}`);
  const statements = block.children().filter((node) => node.isNamed() && node.kind() !== "comment");
  const before = statements.slice(0, statements.findIndex((node) => node.id() === returned.id()));
  const other = before.find((node) => !["lexical_declaration", "variable_declaration", "expression_statement"].includes(String(node.kind())));
  if (other) return fail(`the layout runs other code (${other.kind().replace(/_/g, " ")}) before it renders <html>`);
  const declared = (node: SgNode) => node.kind() === "expression_statement" ? [] :
    node.findAll({ rule: { kind: "variable_declarator" } }).flatMap((d) => identifiersIn(d.field("name")?.text() ?? ""));
  const entries: string[] = [];
  const needed = new Set<string>();
  for (const { tag, attribute } of dropped) {
    const named = /^([\w:-]+)\s*=\s*\{([\s\S]*)\}$/.exec(attribute);
    const spread = /^\{\s*\.\.\.([\s\S]*)\}$/.exec(attribute);
    if (!named && !spread) return fail(`<${tag} ${attribute}> isn't an attribute with an expression`);
    const expression = (named ? named[2] : spread?.[1]) ?? "";
    entries.push(`${tag}:${named ? `${JSON.stringify(named[1])}: (${expression.trim()})` : `...(${expression.trim()})`}`);
    for (const name of identifiersIn(expression)) if (renderLocals.has(name)) needed.add(name);
  }
  // Only the declarations the attributes read, following their references: anything else would run twice per request
  // (in beforeLoad, then in the layout). A statement's reads follow every declaration before the return, a local named
  // like a route param included.
  const sliced = new Set<SgNode>();
  const declaredBefore = new Set(before.flatMap(declared));
  for (let grew = true; grew; ) {
    grew = false;
    for (const node of before) {
      if (sliced.has(node) || !declared(node).some((name) => needed.has(name))) continue;
      sliced.add(node);
      for (const name of identifiersIn(node.text())) if (renderLocals.has(name) || declaredBefore.has(name)) needed.add(name);
      grew = true;
    }
  }
  const declaredHere = new Set([...sliced].flatMap(declared));
  const missing = [...needed].filter((name) => !declaredHere.has(name));
  if (missing.length) return fail(`${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} computed in nested code`);
  const kept = before.filter((node) => sliced.has(node));
  // A statement left out that runs before one kept (setRequestLocale(locale) before getLocale()) may be what the kept
  // one depends on: leaving it out could change the value, copying it would run its effect twice.
  const lastKept = kept.length ? before.indexOf(kept[kept.length - 1] as SgNode) : -1;
  const between = before.slice(0, lastKept).find((node) => !sliced.has(node));
  if (between) return fail(`it runs ${between.text().split("\n")[0]?.trim().slice(0, 60)} before the statements that compute it, which can't be left out or run twice safely`);
  if (kept.some((node) => identifiersIn(node.text()).includes("children") || node.find({ rule: { any: [{ kind: "jsx_element" }, { kind: "jsx_self_closing_element" }] } })))
    return fail("the statements that compute them read children or render JSX");
  const parameters = fn.field("parameters");
  const single = fn.field("parameter");
  const named = parameters?.children().filter((node) => node.isNamed() && node.kind() !== "comment") ?? (single ? [single] : []);
  const first = named[0];
  const verbatim = parameters?.text() ?? `(${single?.text() ?? ""})`;
  // An untyped parameter takes the component's own props type (`const RootLayout: FC<…> = async ({ children }) =>`).
  const componentName = fn.kind() === "function_declaration"
    ? fn.field("name")?.text()
    : fn.parent()?.kind() === "variable_declarator" ? fn.parent()?.field("name")?.text() : undefined;
  const typescript = !/\.[cm]?jsx?$/.test(layout.getRoot().filename());
  const parameterText = !first ? "()"
    : !typescript || first.field("type") || !componentName || named.length > 1 ? verbatim
    : `(${(first.field("pattern") ?? first).text()}: Parameters<typeof ${componentName}>[0])`;
  const object = (tag: "html" | "body") => `{ ${entries.filter((entry) => entry.startsWith(`${tag}:`)).map((entry) => entry.slice(tag.length + 1)).join(", ")} }`;
  const functionText = `

// Written by the Next.js to TanStack Start codemod: the <html> and <body> attributes this layout computes
// as it renders, for the document (src/routes/__root.tsx). It repeats the statements that compute them.
export async function ${DOCUMENT_ATTRIBUTES}${parameterText} {
${kept.map((node) => `  ${node.text()}`).join("\n")}
  return { html: ${object("html")}, body: ${object("body")} };
}
`;
  return { slice: { functionText, takesProps: Boolean(first) }, why: null };
}

function localDeclarationNames(root: SgNode): Set<string> {
  return new Set([
    ...topLevelDeclarations(root).flatMap((declaration) => declaration.names),
    ...root.findAll({ rule: { kind: "import_statement" } }).flatMap(localNames),
  ]);
}

/** The document's own reading of the attributes the layout's beforeLoad computed (`documentAttributes` in a match's context). */
const DOCUMENT_ATTRIBUTES_READER = `type DocumentAttributes = { html?: ComponentProps<"html">; body?: ComponentProps<"body"> };
const NO_DOCUMENT_ATTRIBUTES: DocumentAttributes = {};
/** The <html> and <body> attributes the document layout computed for this request, in its route's beforeLoad. */
function documentAttributesOf(matches: readonly { context?: unknown }[]): DocumentAttributes {
  for (const match of matches) {
    const context = match.context;
    if (context && typeof context === "object" && "documentAttributes" in context) return (context.documentAttributes as DocumentAttributes | null) ?? NO_DOCUMENT_ATTRIBUTES;
  }
  return NO_DOCUMENT_ATTRIBUTES;
}
`;

/** A comment over the document naming the <html>/<body> attributes left with the layout. */
function droppedNote(html: Shell, body: Shell): string {
  const dropped = [
    ...html.dropped.map((a) => `<html ${a}>`),
    ...body.dropped.map((a) => `<body ${a}>`),
  ];
  return dropped.length
    ? `// Not carried over: ${dropped.join(", ")}. The layout computes these as it renders, so the document can't read them.\n`
    : "";
}

function identifiersIn(text: string): string[] {
  return text.match(/[A-Za-z_$][\w$]*/g) ?? [];
}

/** An import path from the root layout, seen from the root route file; Next.js modules go to their stand-ins. */
function rebase(source: string, route: PlannedRoute): string {
  if (MODULE_MAP[source])
    return mappedSpecifier(
      route.routeFile,
      source,
      route.routeFile.replace(/\/routes\/.*$/, "/start"),
    )!;
  if (!source.startsWith(".")) return source;
  const dir = route.source.split("/").slice(0, -1);
  for (const part of source.split("/")) {
    if (part === ".") continue;
    if (part === "..") dir.pop();
    else dir.push(part);
  }
  return relativeImport(route.routeFile, dir.join("/"));
}

function namedOrDefault(
  statement: SgNode,
  wanted: string[],
  from: string,
): string {
  const clause = statement.children().find((c) => c.kind() === "import_clause");
  const defaultName = clause
    ?.children()
    .find((c) => c.kind() === "identifier")
    ?.text();
  const namespace = clause
    ?.find({ rule: { kind: "namespace_import" } })
    ?.find({ rule: { kind: "identifier" } })
    ?.text();
  const parts: string[] = [];
  if (defaultName && wanted.includes(defaultName)) parts.push(defaultName);
  if (namespace && wanted.includes(namespace)) parts.push(`* as ${namespace}`);
  const named = (
    clause?.findAll({ rule: { kind: "import_specifier" } }) ?? []
  ).flatMap((specifier) => {
    const name = specifier.field("name")!.text();
    const alias = specifier.field("alias")?.text();
    return wanted.includes(alias ?? name)
      ? [alias ? `${name} as ${alias}` : name]
      : [];
  });
  if (named.length) parts.push(`{ ${named.join(", ")} }`);
  return `import ${parts.join(", ")} from ${JSON.stringify(from)};`;
}

/** How the next/font stand-in names a font's classes and stack (stand-ins/next/font.ts); fonts.css is written from the same rules. */
const fontSlug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
const listOf = (value: string | string[] | undefined) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];
const GENERIC =
  /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-\w+|emoji|math|fangsong|inherit)$/;
const quoteFamily = (family: string) =>
  GENERIC.test(family) || /^[A-Za-z][\w-]*$/.test(family)
    ? family
    : `"${family}"`;

/** The family a next/font/local call declares: its first file's name (Next.js derives one too). */
function localFamily(options: Pick<FontOptions, "src" | "family">): string {
  if (options.family) return options.family;
  const first =
    typeof options.src === "string"
      ? options.src
      : (options.src?.[0]?.path ?? "local");
  return `nf ${(first.split("/").at(-1) ?? first).replace(/\.[^.]+$/, "")}`;
}

/** The words of a family name: `nf GeistMono-Variable` is nf, geist, mono, variable. */
const familyWords = (family: string) =>
  family
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/**
 * The generic family after a font with no `fallback`, from whole words of its name: "Mono" or
 * "Code" (Fira Code, Source Code Pro) is monospace, so "Codemod Sans" isn't; "Serif" (not "Sans
 * Serif") and a few serif families are serif; the rest sans-serif.
 */
function genericFallback(family: string): string[] {
  const name = familyWords(family);
  const has = (word: string) => name.includes(word);
  if (
    has("mono") ||
    has("monospace") ||
    has("monospaced") ||
    (has("code") && !has("sans") && !has("serif"))
  )
    return ["ui-monospace", "monospace"];
  if (
    !has("sans") &&
    (has("serif") || ["playfair", "lora", "merriweather"].some(has))
  )
    return ["serif"];
  return ["system-ui", "sans-serif"];
}

/** The class names, CSS variable and font-family stack a font call stands for; fonts.css is written from the same. */
function fontParts(family: string, options: FontOptions = {}) {
  const weights = listOf(options.weight).filter((w) => w !== "variable");
  const styles = listOf(options.style);
  const key = fontSlug(
    [
      family,
      weights.length === 1 ? weights[0] : "",
      styles.length === 1 ? styles[0] : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
  return {
    family,
    stack: [
      quoteFamily(family),
      ...(options.fallback ?? genericFallback(family)).map(quoteFamily),
    ].join(", "),
    className: `__nf_${key}`,
    variableClass: options.variable
      ? `__nfv_${fontSlug(`${options.variable} ${family}`)}`
      : "",
    variable: options.variable,
    weight: weights.length === 1 ? Number(weights[0]) : undefined,
    style: styles.length === 1 ? styles[0] : undefined,
  };
}

const familyOf = (exportName: string) => exportName.replace(/_/g, " ");

/** The family a call's classes are named after: the loader's, or for a local font the one its files give. */
const familyNameOf = (call: FontCall) =>
  call.family ?? localFamily(call.options);

/** Where the geist package keeps its variable fonts, under dist/fonts: every version that has geist/font/sans (1.1 on) ships them. */
const GEIST_FILES: Record<string, string> = {
  Geist: "geist-sans/Geist-Variable.woff2",
  "Geist Mono": "geist-mono/GeistMono-Variable.woff2",
};

/**
 * The prefix fonts.css gives the geist package's font files. The package's exports don't include
 * them, so vite.config.ts aliases the prefix to the package's dist/fonts (geistFontsAlias).
 */
const GEIST_FONTS_PREFIX = "next-to-start-geist-fonts/";

/** The vite.config.ts import and resolve.alias entry that point GEIST_FONTS_PREFIX at the installed geist package's fonts. */
const geistFontsAlias = {
  imports: ['import { createRequire } from "node:module";'],
  lines: [
    `      { find: /^${GEIST_FONTS_PREFIX.replace(/\//g, "\\/")}/, replacement: \`\${nodePath.join(nodePath.dirname(createRequire(import.meta.url).resolve("geist/font/sans")), "fonts")}/\` },`,
  ],
};

/** Weight ranges of common variable Google fonts: a call without `weight` loads the whole range. */
const VARIABLE_WEIGHTS: Record<string, string> = {
  Inter: "100..900",
  Geist: "100..900",
  "Geist Mono": "100..900",
  Roboto: "100..900",
  "Roboto Mono": "100..700",
  "Open Sans": "300..800",
  Montserrat: "100..900",
  Raleway: "100..900",
  Nunito: "200..1000",
  "Nunito Sans": "200..1000",
  "Work Sans": "100..900",
  "DM Sans": "100..1000",
  Manrope: "200..800",
  "Plus Jakarta Sans": "200..800",
  Outfit: "100..900",
  "Space Grotesk": "300..700",
  "JetBrains Mono": "100..800",
  "Fira Code": "300..700",
  "IBM Plex Sans": "100..700",
  "Source Sans 3": "200..900",
  "Noto Sans": "100..900",
  Lexend: "100..900",
  Figtree: "300..900",
  Onest: "100..900",
  Mulish: "200..1000",
  Rubik: "300..900",
  Karla: "200..800",
  Archivo: "100..900",
  Sora: "100..800",
  Urbanist: "100..900",
  "Playfair Display": "400..900",
  Lora: "400..700",
  Merriweather: "300..900",
  Oswald: "200..700",
  Quicksand: "300..700",
  Cabin: "400..700",
  Caveat: "400..700",
  "Bricolage Grotesque": "200..800",
  "Instrument Sans": "400..700",
  "Red Hat Display": "300..900",
};

/** src/start/next/font-google.ts: one loader per font the app imports. */
function googleFontsModule(exportNames: string[]): string {
  return `// next/font/google without Next.js's font loader. Written by the Next.js to TanStack Start codemod:
// one loader per font the app imports; fonts.css declares the classes they hand back.
${exportNames.length ? 'import { nextFont, type FontOptions } from "./font";\n' : "export {};\n"}${exportNames.map((name) => `\nexport const ${name} = (options: FontOptions = {}) => nextFont(${JSON.stringify(familyOf(name))}, options);`).join("")}
`;
}

function resolveFrom(file: string, path: string): string {
  const dir = file.split("/").slice(0, -1);
  for (const part of path.split("/")) {
    if (part === "..") dir.pop();
    else if (part !== ".") dir.push(part);
  }
  return dir.join("/");
}

const FORMATS: Record<string, string> = {
  woff2: "woff2",
  woff: "woff",
  ttf: "truetype",
  otf: "opentype",
  eot: "embedded-opentype",
};

/** The Google Fonts stylesheet URL for the app's Google font calls, or null when there are none. */
function googleFontsHref(calls: FontCall[]): string | null {
  const families = new Map<
    string,
    { weights: Set<string>; range: boolean; italic: boolean; display: string }
  >();
  for (const call of calls.filter((c) => c.kind === "google")) {
    const family = familyNameOf(call);
    const entry = families.get(family) ?? {
      weights: new Set(),
      range: false,
      italic: false,
      display: call.options.display ?? "swap",
    };
    const weights = [call.options.weight ?? []]
      .flat()
      .filter((w) => w !== "variable");
    if (!weights.length) entry.range = true;
    for (const weight of weights) entry.weights.add(weight);
    if ([call.options.style ?? []].flat().includes("italic"))
      entry.italic = true;
    families.set(family, entry);
  }
  if (!families.size) return null;
  const params = [...families]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([family, entry]) => {
      const range = entry.range ? VARIABLE_WEIGHTS[family] : undefined;
      const weights = range
        ? [range]
        : [...entry.weights].sort((a, b) => Number(a) - Number(b));
      let axes = "";
      if (entry.italic)
        axes = weights.length
          ? `:ital,wght@${[0, 1].flatMap((i) => weights.map((w) => `${i},${w}`)).join(";")}`
          : ":ital@0;1";
      else if (weights.length) axes = `:wght@${weights.join(";")}`;
      return `family=${family.replace(/ /g, "+")}${axes}`;
    });
  const display = [...families.values()][0]!.display;
  return `https://fonts.googleapis.com/css2?${params.join("&")}&display=${display}`;
}

/** fonts.css, at `cssFile` (relative to the target): each call's classes and each local font's faces. */
function fontsCss(calls: FontCall[], cssFile: string): string {
  const rules = new Map<string, string>();
  for (const call of calls) {
    const family = familyNameOf(call);
    const parts = fontParts(family, call.options);
    if (call.kind === "geist") {
      const face = [
        `  font-family: "${family}";`,
        `  src: url(${JSON.stringify(`${GEIST_FONTS_PREFIX}${GEIST_FILES[family]}`)}) format("woff2");`,
        `  font-display: ${call.options.display ?? "swap"};`,
        "  font-weight: 100 900;",
        "  font-style: normal;",
      ];
      rules.set(`face ${family} geist`, `@font-face {\n${face.join("\n")}\n}`);
    }
    if (call.kind === "local") {
      const sources = call.sources ?? [];
      for (const source of sources) {
        const url = relativePath(cssFile, resolveFrom(call.file, source.path));
        const format = FORMATS[source.path.split(".").at(-1)!.toLowerCase()];
        const face = [
          `  font-family: "${family}";`,
          `  src: url(${JSON.stringify(url)})${format ? ` format("${format}")` : ""};`,
          `  font-display: ${call.options.display ?? "swap"};`,
          ...(source.weight ? [`  font-weight: ${source.weight};`] : []),
          ...(source.style ? [`  font-style: ${source.style};`] : []),
        ];
        rules.set(
          `face ${family} ${url}`,
          `@font-face {\n${face.join("\n")}\n}`,
        );
      }
    }
    const declarations = [
      `  font-family: ${parts.stack};`,
      ...(parts.weight ? [`  font-weight: ${parts.weight};`] : []),
      ...(parts.style ? [`  font-style: ${parts.style};`] : []),
    ];
    rules.set(
      parts.className,
      `.${parts.className} {\n${declarations.join("\n")}\n}`,
    );
    if (parts.variableClass)
      rules.set(
        parts.variableClass,
        `.${parts.variableClass} {\n  ${parts.variable}: ${parts.stack};\n}`,
      );
  }
  return `/* next/font's classes and faces. Written by the Next.js to TanStack Start codemod from the app's font calls. */\n${[...rules.values()].join("\n\n")}\n`;
}

/** Where each Next.js-only module goes: a support module under src/start/, or another package. */
const MODULE_MAP: Record<string, { support: string } | { module: string }> = {
  next: { support: "metadata" },
  "next/navigation": { support: "next/navigation" },
  "next/link": { support: "next/link" },
  "next/headers": { support: "next/headers" },
  "next/server": { support: "next/server" },
  "next/dynamic": { support: "next/dynamic" },
  "next/image": { support: "next/image" },
  "next/script": { support: "next/script" },
  "next/error": { support: "next/error" },
  "next/font/local": { support: "next/font" },
  "next/font/google": { support: "next/font-google" },
  "next/form": { support: "next/form" },
  "next/cache": { support: "next/cache" },
  "next/constants": { support: "next/constants" },
  "next/root-params": { support: "next/root-params" },
  "next/web-vitals": { support: "next/web-vitals" },
  "geist/font/mono": { support: "geist/font" },
  "geist/font/sans": { support: "geist/font" },
  "next/og": { module: "@vercel/og" },
  "server-only": { module: START_MODULES.serverOnly },
  "client-only": { module: START_MODULES.clientOnly },
};

/** The specifier `file` uses for a module of the map, or null when the map doesn't cover it. */
function mappedSpecifier(
  file: string,
  specifier: string,
  supportDir: string,
): string | null {
  // The Vite resolver distinguishes SSR (where Next also runs Client Components)
  // from RSC. Writing the Start marker into the source would bypass that shim.
  if (specifier === "client-only") return specifier;
  const target = MODULE_MAP[specifier];
  if (!target) return null;
  return "module" in target
    ? target.module
    : relativeImport(file, `${supportDir}/${target.support}.ts`);
}

/** Module specifier strings in imports, re-exports, `import()` and `vi.mock()`/`jest.mock()`. */
function specifierStrings(root: SgNode): SgNode[] {
  const out: SgNode[] = [];
  for (const statement of root.findAll({
    rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] },
  })) {
    const source = statement.field("source");
    if (source) out.push(source);
  }
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    const name = fn?.text() ?? "";
    if (
      !/^(import|require|vi\.mock|vi\.doMock|vi\.importActual|jest\.mock|jest\.requireActual)$/.test(
        name,
      )
    )
      continue;
    const first = call
      .field("arguments")
      ?.children()
      .find((c) => c.kind() === "string");
    if (first) out.push(first);
  }
  return out;
}

function rewriteModules(
  root: SgNode,
  file: string,
  supportDir: string,
  rewritten: readonly SgNode[] = [],
): Edit[] {
  const edits: Edit[] = [];
  for (const string of specifierStrings(root)) {
    if (rewritten.some((statement) => within(string, statement))) continue;
    const text = string.text();
    const specifier = text.slice(1, -1);
    const typeImport = compatibleTypeImport(string);
    if (typeImport) {
      const target = mappedSpecifier(file, typeImport.module, supportDir)!;
      edits.push(replace(string.parent()!, `import type { ${typeImport.bindings.join(", ")} } from ${JSON.stringify(target)};`));
      continue;
    }
    const mapped = mappedSpecifier(file, specifier, supportDir);
    if (mapped) edits.push(replace(string, `${text[0]}${mapped}${text[0]}`));
  }
  return edits;
}

/** Only recognize stand-in types; other exports of these entry points stay unsupported. */
function compatibleTypeImport(literal: SgNode): { module: string; bindings: string[] } | null {
  const specifier = literal.text().slice(1, -1).replace(/\.js$/, "");
  const target = specifier === "next/types"
    ? { module: "next", names: ["MetadataRoute", "Metadata", "ResolvingMetadata", "Viewport"] }
    : specifier === "next/dist/server/web/spec-extension/adapters/request-cookies"
      ? { module: "next/headers", names: ["ReadonlyRequestCookies"] }
      : null;
  if (!target || literal.parent()?.kind() !== "import_statement") return null;
  const clause = literal.parent()?.children().find((node) => node.kind() === "import_clause");
  const named = clause?.children().find((node) => node.kind() === "named_imports");
  const bindings = named?.children().filter((node) => node.kind() === "import_specifier");
  if (clause?.children().filter((node) => node.isNamed()).length !== 1 || !bindings?.length) return null;
  const imports: string[] = [];
  for (const binding of bindings) {
    const name = binding.field("name")?.text() ?? "";
    if (!target.names.includes(name)) return null;
    const alias = binding.field("alias")?.text();
    imports.push(alias ? `${name} as ${alias}` : name);
  }
  return { module: target.module, bindings: imports };
}

/** Keep the original module and its initialization intact, behind a reference-only facade. */
function actionFacade(
  file: string,
  implementation: string,
  supportDir: string,
  actions: readonly ServerActionExport[],
  types: readonly string[],
): string {
  const ts = /\.[cm]?tsx?$/.test(file);
  const impl = JSON.stringify(relativeImport(file, implementation));
  const lines = ["// Generated RPC references. The implementation is never loaded by the browser."];
  if (actions.length) lines.push(
    `import { createServerFn, createServerOnlyFn } from "${START_MODULES.start}";`,
    `import { decodeActionArgs, runAction, serverAction } from ${JSON.stringify(relativeImport(file, `${supportDir}/actions.ts`))};`,
  );
  if (ts && actions.length) lines.push(`import type * as implementation from ${impl};`);
  if (ts && types.length) lines.push(`export type { ${types.join(", ")} } from ${impl};`);
  if (!actions.length && (!ts || !types.length)) lines.push("export {};");
  const identifier = /^[$A-Z_a-z][$\w]*$/;
  const publicNames = new Set(actions.map(action => action.name));
  const bases = new Set([...publicNames].filter(name => identifier.test(name)));
  const names = actions.map(({ name }, index) => {
    if (identifier.test(name)) return name;
    let base = `$export${index}$`;
    while (bases.has(base)) base += "$";
    bases.add(base);
    return base;
  });
  const bindings = new Set(["createServerFn", "createServerOnlyFn", "decodeActionArgs", "runAction", "serverAction", "implementation", ...names.flatMap(name => [`${name}$fn`, `${name}$action`])]);
  const reserved = new Set("arguments await break case catch class const continue debugger default delete do else enum eval export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield".split(" "));
  // Keep the file and named $fn bindings stable for Start action IDs. The
  // Start erases the whole server-only closure in the browser. In particular,
  // there is no top-level value import for verbatimModuleSyntax to preserve.
  for (const [index, action] of actions.entries()) {
    const name = names[index]!;
    const key = /^['"]/.test(action.name) ? action.name : JSON.stringify(action.name);
    const member = `implementation[${key}]`;
    const inner = `${name}$action`;
    const params = `Parameters<typeof ${member}>`;
    const reference = `serverAction${ts ? `<typeof ${member}>` : ""}(${name}$fn, ${action.arity}, ${inner});`;
    let declaration = `export const ${name} = ${reference}`;
    if (name !== action.name || reserved.has(name) || bindings.has(name)) {
      let local = `${name}$reference`;
      while (publicNames.has(local) || bindings.has(local)) local += "$";
      bindings.add(local);
      declaration = `const ${local} = ${reference}\nexport { ${local} as ${action.name} };`;
    }
    lines.push(
      "",
      `const ${inner} = createServerOnlyFn(${ts ? "(" : ""}async (...args${ts ? `: ${params}` : ""}) => (await import(${impl}))[${key}](...args)${ts ? `) as typeof ${member}` : ""});`,
      // Start only special-cases FormData on its own, not a union. Leave the identity
      // validator's input unknown; decodeActionArgs checks it before calling the action.
      `const ${name}$fn = ${serverFn({ method: "POST", callee: "createServerFn", validator: ts ? "(data: unknown) => data" : "(data) => data", handler: `({ data }) => runAction(() => ${inner}(${ts ? `...(decodeActionArgs(data) as ${params})` : "...decodeActionArgs(data)"}))` })};`,
      declaration,
    );
  }
  return lines.join("\n") + "\n";
}

/** React.cache in server modules becomes the per-request cache, which also memoizes outside a render. */
function migrateReactCache(
  root: SgNode,
  file: string,
  supportDir: string,
  directive: string | null,
): Edit[] {
  if (directive === "use client") return [];
  const edits: Edit[] = [];
  const target = relativeImport(file, `${supportDir}/request-cache.ts`);
  let local: string | null = null;
  const useCache = () => {
    if (local) return local;
    const imported = ensureImport(root, { from: target, name: "cache" });
    if (imported.edit) edits.push(imported.edit);
    return (local = imported.name);
  };
  for (const statement of root.findAll({
    rule: { kind: "import_statement" },
  })) {
    if (
      statement.field("source")?.text().slice(1, -1) !== "react" ||
      statement.text().startsWith("import type")
    )
      continue;
    const specifiers = statement.findAll({
      rule: { kind: "import_specifier" },
    });
    const cacheSpecifier = specifiers.find(
      (s) => s.field("name")?.text() === "cache",
    );
    if (cacheSpecifier) {
      const alias = cacheSpecifier.field("alias")?.text() ?? "cache";
      const rest = specifiers
        .filter((s) => s !== cacheSpecifier)
        .map((s) => s.text());
      const clause = statement
        .children()
        .find((c) => c.kind() === "import_clause")!;
      const defaultOrNamespace = clause
        .children()
        .filter(
          (c) => c.kind() === "identifier" || c.kind() === "namespace_import",
        )
        .map((c) => c.text());
      const head = [
        ...defaultOrNamespace,
        rest.length ? `{ ${rest.join(", ")} }` : "",
      ]
        .filter(Boolean)
        .join(", ");
      const importText = `import { cache${alias === "cache" ? "" : ` as ${alias}`} } from ${JSON.stringify(target)};`;
      edits.push(
        replace(
          statement,
          head ? `import ${head} from "react";\n${importText}` : importText,
        ),
      );
      local = alias;
    }
    const namespace = statement
      .find({ rule: { kind: "namespace_import" } })
      ?.find({ rule: { kind: "identifier" } })
      ?.text();
    const defaultName = statement
      .children()
      .find((c) => c.kind() === "import_clause")
      ?.children()
      .find((c) => c.kind() === "identifier")
      ?.text();
    for (const name of [namespace, defaultName]) {
      if (!name) continue;
      for (const member of root.findAll({
        rule: { kind: "member_expression", pattern: `${name}.cache` },
      })) {
        edits.push(replace(member, useCache()));
      }
    }
  }
  return edits;
}

/**
 * Warn on direct package imports from instrumentation, where Nitro's startup
 * graph does not enable the react-server condition. Do not infer the actual
 * target of a subpath or claim that a package's `node`/`import` can't win.
 */
function instrumentationConditionFlags(root: SgNode, file: string): Flag[] {
  const flags: Flag[] = [];
  const seen = new Set<string>();
  for (const literal of specifierStrings(root)) {
    const statement = literal.parent();
    if (!statement || /^(?:import|export)\s+type\b/.test(statement.text())) continue;
    if (statement.kind() === "arguments" && !/^(?:import|require)$/.test(statement.parent()?.field("function")?.text() ?? "")) continue;
    const specifier = literal.text().slice(1, -1);
    const name = /^(?:@[\w.-]+\/)?[\w-][\w.-]*(?=\/|$)/.exec(specifier)?.[0];
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const dirs = file.split("/").slice(0, -1);
    for (let depth = dirs.length; depth >= 0; depth--) {
      const dir = dirs.slice(0, depth).join("/");
      const path = `${dir ? `${dir}/` : ""}node_modules/${name}/package.json`;
      try {
        if (!files.exists(path)) continue;
        const { exports } = JSON.parse(files.read(path)) as { exports?: unknown };
        if (/"react-server":/.test(JSON.stringify(exports ?? null))) flags.push({
          file,
          line: literal.range().start.line + 1,
          why: `${name} declares a react-server export condition; instrumentation runs in Nitro's startup graph, which uses Node/default exports instead of react-server. Check the startup import or use a Node-compatible entry`,
        });
      } catch {
        // An unreadable nearer manifest is not evidence about an ancestor copy.
      }
      break;
    }
  }
  return flags;
}

/**
 * `new Worker(new URL("pkg/worker", import.meta.url))`: webpack resolves the bare specifier, Vite only
 * relative ones. Vite's `?worker` import builds the worker and gives a constructor.
 */
function migrateWorkerUrls(root: SgNode): Edit[] {
  const edits: Edit[] = [];
  for (const created of root.findAll({ rule: { kind: "new_expression" } })) {
    const ctor = created.field("constructor")?.text();
    if (ctor !== "Worker" && ctor !== "SharedWorker") continue;
    const args =
      created
        .field("arguments")
        ?.children()
        .filter((c) => c.isNamed()) ?? [];
    const url = args[0];
    if (
      url?.kind() !== "new_expression" ||
      url.field("constructor")?.text() !== "URL"
    )
      continue;
    const urlArgs =
      url
        .field("arguments")
        ?.children()
        .filter((c) => c.isNamed()) ?? [];
    const specifier =
      urlArgs[0]?.kind() === "string" ? urlArgs[0].text().slice(1, -1) : null;
    if (
      !specifier ||
      specifier.startsWith(".") ||
      specifier.startsWith("/") ||
      /^[a-z]+:/.test(specifier) ||
      urlArgs[1]?.text() !== "import.meta.url"
    )
      continue;
    const base = specifier
      .split("/")
      .pop()!
      .replace(/\W+(\w)/g, (_, c: string) => c.toUpperCase())
      .replace(/^\w/, (c) => c.toUpperCase());
    const imported = ensureImport(root, {
      from: `${specifier}?${ctor === "Worker" ? "worker" : "sharedworker"}`,
      default: `${base}${ctor}`,
    });
    if (imported.edit) edits.push(imported.edit);
    edits.push(
      replace(
        created,
        `new ${imported.name}(${args
          .slice(1)
          .map((a) => a.text())
          .join(", ")})`,
      ),
    );
  }
  return edits;
}

/** The module-level directive (`"use client"`, `"use server"`), or null. */
function directiveOf(root: SgNode): { node: SgNode; value: string } | null {
  for (const child of root.children()) {
    if (child.kind() === "comment" || child.kind() === "hash_bang_line") continue;
    if (child.kind() !== "expression_statement") return null;
    const string = child.children().find((c) => c.kind() === "string");
    if (
      !string ||
      child.children().filter((c) => c.kind() !== ";").length !== 1
    )
      return null;
    const value = string.text().slice(1, -1);
    if (value === "use server" || value === "use client") return { node: child, value };
  }
  return null;
}

/** One function a `"use server"` module exports. */
interface ServerActionExport {
  name: string;
  /** How many arguments it takes; Infinity when the value isn't a function this can read. */
  arity: number;
}

function parameterCount(params: SgNode): number {
  if (params.kind() === "identifier") return 1;
  // (...args): every argument the call has (a .bind() value, a form's FormData) goes to the server.
  if (params.children().some((c) => c.kind() === "rest_pattern" || c.field("pattern")?.kind() === "rest_pattern")) return Infinity;
  return params
    .children()
    .filter(
      (c) =>
        /parameter|identifier|pattern/.test(String(c.kind())) &&
        c.kind() !== "comment",
    ).length;
}

/**
 * The exports of a `"use server"` module. Such a module may only export async functions, so a
 * value this can't read (`authActionClient.action(...)`) is one too.
 */
function serverActionExports(root: SgNode, file: string) {
  const actions: ServerActionExport[] = [];
  const flags: Flag[] = [];
  const types = new Set<string>();
  const locals = new Map<string, SgNode>();
  const typeOnly = new Set<string>();
  for (const item of root.children()) {
    const declaration = item.kind() === "export_statement" ? item.field("declaration") : item;
    if (!declaration) continue;
    const name = declaration.field("name")?.text();
    if (name) {
      if (["interface_declaration", "type_alias_declaration"].includes(declaration.kind())) typeOnly.add(name);
      else locals.set(name, declaration);
    }
    for (const binding of declaration.children().filter(child => child.kind() === "variable_declarator")) {
      const value = binding.field("value");
      const name = binding.field("name");
      if (name?.kind() === "identifier" && value) locals.set(name.text(), value);
    }
    for (const specifier of declaration.findAll({ rule: { kind: "import_specifier" } })) {
      if (!declaration.children().some(child => child.kind() === "type") &&
          !specifier.children().some(child => child.kind() === "type")) continue;
      const name = (specifier.field("alias") ?? specifier.field("name"))?.text();
      if (name) typeOnly.add(name);
    }
  }
  const flag = (name: string, node: SgNode, reason: string) => flags.push({
    file, line: node.range().start.line + 1,
    why: `"use server" export ${name}: ${reason}; not exposed by the generated action facade`,
  });
  const obviousNonActions = new Set([
    "array", "class", "class_declaration", "enum_declaration", "false", "generator_function",
    "generator_function_declaration", "null", "number", "object", "regex", "string",
    "template_string", "true", "undefined",
  ]);
  const add = (name: string, value: SgNode | null, node: SgNode) => {
    const seen = new Set<string>();
    while (value) {
      if (["parenthesized_expression", "as_expression", "satisfies_expression", "non_null_expression"].includes(value.kind())) {
        value = value.children().find(child => child.isNamed() && child.kind() !== "comment") ?? null;
        continue;
      }
      if (value.kind() !== "identifier" || seen.has(value.text())) break;
      seen.add(value.text());
      if (typeOnly.has(value.text()) && !locals.has(value.text())) {
        types.add(name);
        return;
      }
      value = locals.get(value.text()) ?? null;
    }
    const kind = value?.kind() ?? "";
    const callable = /^(arrow_function|function_expression|function_declaration|function)$/.test(kind);
    if (obviousNonActions.has(kind) || (callable && !value!.children().some(child => child.kind() === "async"))) {
      flag(name, node, "only async functions can be server actions");
      return;
    }
    const params = callable ? value!.field("parameters") ?? value!.field("parameter") : null;
    actions.push({ name, arity: params ? parameterCount(params) : callable ? 0 : Infinity });
  };
  for (const statement of root
    .children()
    .filter((c) => c.kind() === "export_statement")) {
    const declaration = statement.field("declaration");
    const isDefault = statement.children().some(child => child.kind() === "default");
    if (["interface_declaration", "type_alias_declaration"].includes(declaration?.kind() ?? "")) {
      const name = isDefault ? "default" : declaration?.field("name")?.text();
      if (name) types.add(name);
      continue;
    }
    if (["ambient_declaration", "function_signature"].includes(declaration?.kind() ?? "")) continue;
    if (isDefault) {
      add("default", declaration ?? statement.field("value"), statement);
    } else if (declaration && ["lexical_declaration", "variable_declaration"].includes(declaration.kind())) {
      for (const declarator of declaration
        .children()
        .filter((c) => c.kind() === "variable_declarator")) {
        const value = declarator.field("value");
        const name = declarator.field("name")!;
        if (!value || name.kind() !== "identifier") flag(name.text(), declarator, "cannot identify an async function binding");
        else add(name.text(), value, declarator);
      }
    } else if (declaration) {
      const name = declaration.field("name")?.text() ?? declaration.text();
      if (declaration.kind() === "function_declaration") add(name, declaration, statement);
      else flag(name, statement, "only async functions can be server actions");
    } else if (statement.children().some(child => child.kind() === "export_clause")) {
      for (const specifier of statement.findAll({ rule: { kind: "export_specifier" } })) {
        const local = specifier.field("name")!;
        const name = (specifier.field("alias") ?? local).text();
        if (statement.children().some(child => child.kind() === "type") ||
            specifier.children().some(child => child.kind() === "type")) types.add(name);
        else if (statement.field("source")) add(name, null, specifier);
        else add(name, local, specifier);
      }
    } else {
      const namespace = statement.children().find(child => child.kind() === "namespace_export");
      flag(namespace?.children().find(child => child.isNamed())?.text() ?? "*", statement,
        "use explicit named async action exports instead of a namespace, wildcard or CommonJS export");
    }
  }
  return { actions, flags, types: [...types] };
}

/**
 * Every rewrite of one module of the app: next/* imports to the stand-ins, server actions to
 * server functions, React's `cache` to the per-request cache, worker URLs to Vite worker imports,
 * and leaves instrumentation.ts as a regular server module for the Nitro startup plugin.
 */
function moduleEdits(
  root: SgNode,
  file: string,
  supportDir: string,
  module: {
    isRouteModule: boolean;
    isInstrumentation: boolean;
    /** Given, next/link and next/navigation call sites go to TanStack Router's own API where proven. */
    navigation?: NavigationFacts;
  },
): {
  edits: Edit[];
  actionModule?: string;
  implementation?: { path: string; text: string };
  flags?: Flag[];
  native: NativeNavigation | null;
} {
  const directive = directiveOf(root);
  const isFrameworkModule = module.isRouteModule || module.isInstrumentation;
  const splitActions = directive?.value === "use server" && !isFrameworkModule;
  const native = module.navigation
    ? nativeNavigation(root, file, supportDir, {
        ...module.navigation,
        serverActions: splitActions,
      })
    : null;
  const edits = [
    ...(native?.edits ?? []),
    ...rewriteModules(root, file, supportDir, native?.rewrittenImports),
    ...migrateReactCache(root, file, supportDir, directive?.value ?? null),
    ...migrateWorkerUrls(root),
  ];
  if (splitActions || module.isInstrumentation) {
    // Preserve edits inside the original module before splitting or wrapping it.
    const original = root.getRoot().source();
    const intermediate = parse({
      text: root.commitEdits(edits),
      path: file,
      language: "tsx",
    }).root();
    const serverDirective = directiveOf(intermediate);
    const removeDirective = serverDirective?.value === "use server" ? [remove(serverDirective.node)] : [];
    let migrated: string;
    let implementation: { path: string; text: string } | undefined;
    let actionModule: string | undefined;
    let flags: Flag[] | undefined;
    if (splitActions) {
      const exports = serverActionExports(root, file);
      const path = file.replace(/(\.[cm]?[jt]sx?)$/, ".next-action-implementation.server$1");
      if (path === file || files.exists(path)) throw new Error(`${file}: cannot write action implementation at ${path}`);
      // Vite/Start rejects this .server module (and marker) if an import
      // survives in the client graph. It is not a tree-shaking hint.
      implementation = { path, text: `import "${START_MODULES.serverOnly}";\n${intermediate.commitEdits(removeDirective)}` };
      migrated = actionFacade(file, path, supportDir, exports.actions, exports.types);
      actionModule = exports.actions.length ? file : path;
      flags = exports.flags;
    } else {
      migrated = (removeDirective.length ? `import "${START_MODULES.serverOnly}";\n` : "") +
        intermediate.commitEdits(removeDirective);
    }
    if (migrated === original) return { edits: [], native };
    const edit = replace(parse({ text: original, path: file, language: "tsx" }).root(), migrated);
    edit.startPos = 0;
    edit.endPos = utf8Length(original);
    return { edits: [edit], native, actionModule, implementation, flags };
  }
  if (directive?.value === "use server") {
    // A route's default export is consumed by the route loader, not exposed as
    // an RPC. Still reject attempts to import the original route into a client.
    edits.push(replace(directive.node, `import "${START_MODULES.serverOnly}";`));
  }
  return { edits, native };
}

const NAVIGATION_MODULE = "next/navigation";
const LINK_MODULE = "next/link";
const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;
/** Specifiers that name no module the analysis follows: assets, virtual modules, URLs. */
const NOT_A_MODULE =
  /^(node:|virtual:|data:|https?:|\0)|[?#]|\.(css|scss|sass|less|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|json|md|mdx|txt|wasm)$/;
/** What a relative specifier may leave off: nothing, an extension, or an index file. */
const MODULE_ENDINGS = ["", ...[".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".mjs", ".cjs"].flatMap(
  (extension) => [extension, `/index${extension}`],
)];
const NODE_BUILTINS = new Set(
  "assert async_hooks buffer child_process cluster crypto dns events fs http http2 https module net os path perf_hooks process querystring readline stream string_decoder timers tls url util v8 vm worker_threads zlib".split(
    " ",
  ),
);
const TEST_FILE = /(\.(test|spec)\.[cm]?[jt]sx?$)|(^|\/)__tests__\//;
const mocks = (specifier: string) =>
  new RegExp(`\\b(vi|jest)\\.(mock|doMock)\\(\\s*["']${specifier}["']`);

/** The modules tests load, which decides where a rewrite could change what a test sees. */
interface TestLoads {
  /** Modules loaded by a test that mocks next/navigation: its mock must keep reaching them. */
  mockedNavigation: string[];
  /** Modules loaded by a test that mocks next/link. */
  mockedLink: string[];
  /** Modules any test loads: a test may render them without a router, where only the stand-in link renders. */
  loadedByTests: string[];
  /**
   * Imports that resolve to no file of the repository and no installed package (a tsconfig path
   * whose config isn't installed, say). With any, what tests load is unknown, and every module
   * counts as loaded. The first of them, and how many there are.
   */
  unresolved: { first: Flag; count: number } | null;
}

/**
 * Follows imports from the app's test files. A module a test loads with next/navigation or
 * next/link mocked keeps its imports of that module, so the mock still replaces them.
 */
function modulesTestsLoad(
  app: Pick<NextApp, "dir">,
  inventory: FromStep<Pick<AppCodeFacts, "sources">>,
): TestLoads {
  const { imports } = symbols("tsx");
  const tests: SgNode[] = [];
  const mocking: Record<string, SgNode[]> = {
    [NAVIGATION_MODULE]: [],
    [LINK_MODULE]: [],
  };
  const mockedInSetup = new Set<string>();
  let targetDir = "";
  for (const path of inventory.sources) {
    const isTest = TEST_FILE.test(path);
    const text = files.read(path);
    const mocked = Object.keys(mocking).filter((specifier) =>
      mocks(specifier).test(text),
    );
    if (!isTest && !mocked.length) continue;
    const root = parse({ text, path, language: "tsx" }).root();
    targetDir ||= fileOf(root).slice(0, -path.length);
    if (isTest) tests.push(root);
    for (const specifier of mocked) {
      if (isTest) mocking[specifier]!.push(root);
      else mockedInSetup.add(specifier);
    }
  }
  const unresolved: Flag[] = [];
  const ownModule = (file: string) =>
    app.dir === "." || app.dir === "" || file.startsWith(`${app.dir}/`);
  const installed = new Map<string, boolean>();
  /** A package linked from outside the target (a package manager's store) is installed too: `files` refuses to follow the link. */
  const exists = (manifest: string) => {
    try {
      return files.exists(manifest);
    } catch {
      return true;
    }
  };
  const isInstalled = (from: string, name: string) => {
    const dirs = from.split("/").slice(0, -1);
    for (let depth = dirs.length; depth >= 0; depth--) {
      const dir = dirs.slice(0, depth).join("/");
      const manifest = `${dir && `${dir}/`}node_modules/${name}/package.json`;
      if (!installed.has(manifest)) installed.set(manifest, exists(manifest));
      if (installed.get(manifest)) return true;
    }
    return false;
  };
  const loadedBy = (roots: SgNode[]) => {
    const seen = new Set(roots.map(fileOf));
    const queue = [...roots];
    for (let module = queue.pop(); module; module = queue.pop()) {
      const edges = imports.get(module) ?? [];
      const resolved = new Set(edges.map((edge) => edge.specifier));
      const file = fileOf(module).slice(targetDir.length);
      for (const string of specifierStrings(module)) {
        const specifier = string.text().slice(1, -1);
        // Next itself provides these exact boundary markers. Vite maps them to
        // Start's corresponding guards; there isn't a test-reachable file to walk.
        if (resolved.has(specifier) || NOT_A_MODULE.test(specifier) || specifier === "server-only" || specifier === "client-only") continue;
        const name = /^(@[^/]+\/[^/]+|[^./@][^/]*)/.exec(specifier)?.[0];
        const typesOf = name && `@types/${name.replace(/^@/, "").replace("/", "__")}`;
        if (
          name &&
          (NODE_BUILTINS.has(name) ||
            isInstalled(file, name) ||
            isInstalled(file, typesOf!))
        )
          continue;
        const relative = specifier.startsWith(".")
          ? MODULE_ENDINGS.map((ending) => resolveFrom(file, specifier) + ending).find(
              (candidate) => SCRIPT_FILE.test(candidate) && exists(candidate),
            )
          : undefined;
        if (relative) {
          const reached = `${targetDir}${relative}`;
          if (!seen.has(reached)) {
            seen.add(reached);
            queue.push(
              parse({
                text: files.read(relative),
                path: relative,
                language: "tsx",
              }).root(),
            );
          }
          continue;
        }
        if (!ownModule(file)) continue;
        unresolved.push({
          file,
          line: string.range().start.line + 1,
          why: `"${specifier}" resolves to no file and no installed package`,
        });
      }
      for (const { node } of edges) {
        const reached = fileOf(node);
        if (seen.has(reached)) continue;
        seen.add(reached);
        if (SCRIPT_FILE.test(reached) && reached.startsWith(targetDir))
          queue.push(node);
      }
    }
    return [...seen]
      .filter((file) => file.startsWith(targetDir))
      .map((file) => file.slice(targetDir.length))
      .sort();
  };
  const loadedByTests = loadedBy(tests);
  const everything = [...inventory.sources].sort();
  const mockedIn = (specifier: string) => {
    if (mockedInSetup.has(specifier)) return loadedByTests;
    const loaded = loadedBy(mocking[specifier]!);
    return unresolved.length && loaded.length ? everything : loaded;
  };
  const mockedNavigation = mockedIn(NAVIGATION_MODULE);
  const mockedLink = mockedIn(LINK_MODULE);
  return {
    mockedNavigation,
    mockedLink,
    loadedByTests: unresolved.length && tests.length ? everything : loadedByTests,
    unresolved:
      tests.length && unresolved.length
        ? { first: unresolved[0]!, count: unresolved.length }
        : null,
  };
}

/**
 * The flag for call sites that stayed on a stand-in only because what tests load is unknown:
 * installing dependencies and running again may let them use TanStack Router's own API.
 */
function unknownTestLoads(
  loads: FromStep<TestLoads>,
  navigation: FromStep<NavigationReport>,
  install: { ran: boolean; skippedScripts: readonly string[] } = {
    ran: false,
    skippedScripts: [],
  },
): Flag[] {
  const kept = Object.entries(navigation.kept)
    .filter(([why]) => why.includes("a test "))
    .reduce((sum, [, count]) => sum + count, 0);
  if (!loads.unresolved || !kept) return [];
  const { first, count } = loads.unresolved;
  const more = count > 1 ? ` (and ${count - 1} more imports)` : "";
  // The analysis runs once, before the write: finalizing again doesn't redo it.
  const again =
    "migrate again from the Next.js app (restore it first: git checkout and git clean the migration's changes); finalizing again doesn't redo this analysis";
  const way = !install.ran
    ? `Install dependencies, then ${again}`
    : install.skippedScripts.length
      ? `The install skipped lifecycle scripts, which may generate that module (${install.skippedScripts.join("; ")}). Either run the code generators among them yourself (not a database migration that shares the script, such as prisma migrate deploy) and ${again.replace("migrate again", "migrate again with --param install=false")}, or ${again.replace("migrate again", "migrate again with --param lifecycleScripts=true")}`
      : `Make it resolve (install the package or generate the file), then ${again}`;
  return [
    {
      ...first,
      why: `${first.why}${more}, so what tests load is unknown: ${kept} next/link and next/navigation call sites keep their stand-ins in case a test reaches them. ${way}`,
    },
  ];
}

/** A node's file, as an absolute path. */
function fileOf(node: SgNode): string {
  return node.getRoot().filename();
}

/** One navigation API's call sites: how many now call TanStack Router, how many stayed on the stand-in. */
interface NativeCount {
  native: number;
  standIn: number;
}

/** What became of the app's next/link and next/navigation call sites. */
interface NavigationReport {
  /** `<Link href>` elements: `native` ones are TanStack Router's `<Link to params>`. */
  link: NativeCount;
  /** `useRouter()` calls: `native` ones are `useNavigate()` or TanStack Router's `useRouter()`. */
  useRouter: NativeCount;
  /** `router.push()` and `router.replace()` calls: `typed` navigate to a route, `href` to a URL the code computes. */
  navigate: { typed: number; href: number; standIn: number };
  notFound: NativeCount;
  /** `redirect()` and `permanentRedirect()` calls. */
  redirect: NativeCount;
  /** Why call sites stayed on the stand-ins, with how many each. */
  kept: Record<string, number>;
}

const emptyNavigationReport = (): NavigationReport => ({
  link: { native: 0, standIn: 0 },
  useRouter: { native: 0, standIn: 0 },
  navigate: { typed: 0, href: 0, standIn: 0 },
  notFound: { native: 0, standIn: 0 },
  redirect: { native: 0, standIn: 0 },
  kept: {},
});

function addNavigationReport(
  total: NavigationReport,
  one: NavigationReport,
): void {
  for (const api of ["link", "useRouter", "notFound", "redirect"] as const) {
    total[api].native += one[api].native;
    total[api].standIn += one[api].standIn;
  }
  total.navigate.typed += one.navigate.typed;
  total.navigate.href += one.navigate.href;
  total.navigate.standIn += one.navigate.standIn;
  for (const [why, count] of Object.entries(one.kept))
    total.kept[why] = (total.kept[why] ?? 0) + count;
}

/**
 * The navigation report as a plain-text table, for a person to read at the end of the run: per
 * API how many call sites use TanStack Router's own API and how many kept the stand-in, then
 * why they were kept, most first.
 */
function navigationSummary(report: FromStep<NavigationReport>): string {
  const rows: [string, number, number][] = [
    ["<Link href>", report.link.native, report.link.standIn],
    ["useRouter()", report.useRouter.native, report.useRouter.standIn],
    [
      "router.push/replace",
      report.navigate.typed + report.navigate.href,
      report.navigate.standIn,
    ],
    ["notFound()", report.notFound.native, report.notFound.standIn],
    ["redirect()", report.redirect.native, report.redirect.standIn],
  ];
  const total = rows.reduce(
    (sum, [, native, kept]) => [sum[0] + native, sum[1] + kept],
    [0, 0],
  );
  const table = [
    ["next/link, next/navigation", "native", "kept"],
    ...rows.map(([api, native, kept]) => [api, String(native), String(kept)]),
    ["total", String(total[0]), String(total[1])],
  ];
  const widths = [0, 1, 2].map((i) =>
    Math.max(...table.map((row) => row[i]!.length)),
  );
  const line = (row: string[]) =>
    [
      row[0]!.padEnd(widths[0]!),
      row[1]!.padStart(widths[1]!),
      row[2]!.padStart(widths[2]!),
    ].join("  ");
  const rule = widths.map((w) => "-".repeat(w)).join("  ");
  const lines = [line(table[0]!), rule, ...table.slice(1, -1).map(line), rule, line(table.at(-1)!)];
  const reasons = Object.entries(report.kept).sort(
    ([a, x], [b, y]) => y - x || a.localeCompare(b),
  );
  if (reasons.length) {
    const width = Math.max(...reasons.map(([, count]) => String(count).length));
    lines.push("", "Kept on the stand-in because:");
    for (const [why, count] of reasons)
      lines.push(`  ${String(count).padStart(width)}  ${why}`);
  }
  return lines.join("\n");
}

/** What `nativeNavigation` needs to know about the app beside the module it rewrites. */
interface NavigationFacts {
  /** The `to` of every page route: `/automations/$ruleId`. */
  pages: readonly string[];
  mockedNavigation: ReadonlySet<string>;
  mockedLink: ReadonlySet<string>;
  loadedByTests: ReadonlySet<string>;
  /** The module's exports are server actions, which `migrateUseServer` rewrites whole. */
  serverActions?: boolean;
}

/** The `to` paths links and navigations can name: the plan's pages, as TanStack Router spells them. */
function pagePaths(plan: {
  readonly routes: readonly Pick<PlannedRoute, "kind" | "id" | "routeFile">[];
}): string[] {
  // An id can't say a folder was escaped (`[_]x` reads as a pathless `_x`), so toOfId can't give
  // such a page's path back: links to it keep the stand-in. `[.]` comes back as a dot, which is right.
  const paths = plan.routes
    .filter(
      (route) =>
        route.kind === "page" && !/\[(?!\.\])/.test(route.routeFile),
    )
    .map((route) => toOfId(route.id));
  return [...new Set(paths)].sort();
}

type Flow = ReturnType<typeof dataflow>;

/** A URL as the code builds it: static text, and the expressions interpolated into it. */
interface BuiltUrl {
  pieces: (string | SgNode)[];
  /** The `const` names the URL was read through, innermost last. */
  through: SgNode[];
}

/**
 * The URL an expression evaluates to, when the code shows it: a string, a template, or a `const`
 * holding one (followed with dataflow). Null for anything computed another way.
 */
function builtUrl(
  node: SgNode,
  flow: Flow,
  through: SgNode[] = [],
): BuiltUrl | null {
  const kind = node.kind();
  if (kind === "parenthesized_expression") {
    const inner = node.children().find((child) => child.isNamed());
    return inner ? builtUrl(inner, flow, through) : null;
  }
  if (kind === "string") {
    const text = node.text().slice(1, -1);
    return text.includes("\\") ? null : { pieces: [text], through };
  }
  if (kind === "template_string") {
    const raw = node.text().slice(1, -1);
    const pieces: (string | SgNode)[] = [];
    let cursor = 0;
    for (const hole of node.children()) {
      if (hole.kind() !== "template_substitution") continue;
      const at = raw.indexOf(hole.text(), cursor);
      const inner = hole.children().find((child) => child.isNamed());
      if (at < 0 || !inner) return null;
      pieces.push(raw.slice(cursor, at));
      const nested =
        inner.kind() === "identifier" ? builtUrl(inner, flow, through) : null;
      if (nested) {
        pieces.push(...nested.pieces);
        through = nested.through;
      } else pieces.push(inner);
      cursor = at + hole.text().length;
    }
    pieces.push(raw.slice(cursor));
    if (pieces.some((piece) => typeof piece === "string" && piece.includes("\\")))
      return null;
    return { pieces, through };
  }
  if (kind !== "identifier") return null;
  const read = flow.sources.get(node);
  if (read?.length !== 1 || read[0]!.via !== "read") return null;
  if (read[0]!.kind !== "variable") return null;
  const name = read[0]!.node;
  const declarator = name.parent();
  if (declarator?.kind() !== "variable_declarator") return null;
  if (!declarator.parent()?.text().startsWith("const ")) return null;
  const assigned = flow.sources.get(name);
  if (assigned?.length !== 1 || assigned[0]!.via !== "assign") return null;
  const built = builtUrl(assigned[0]!.node, flow, [...through, name]);
  if (!built) return null;
  const holes = built.pieces.filter(
    (piece): piece is SgNode => typeof piece !== "string",
  );
  return holes.some((hole) => rebound(hole, declarator, node)) ? null : built;
}

/** Whether a name `expression` reads is declared again between `declared` and `use`, so it means another value at `use`. */
function rebound(expression: SgNode, declared: SgNode, use: SgNode): boolean {
  const names = new Set(
    [expression, ...expression.findAll({ rule: { kind: "identifier" } })]
      .filter((node) => node.kind() === "identifier")
      .map((node) => node.text()),
  );
  const outer = declared.ancestors().find((a) => kindIn(a, FUNCTION_KINDS));
  for (const scope of use.ancestors()) {
    if (!kindIn(scope, FUNCTION_KINDS)) continue;
    if (outer && scope.range().start.index === outer.range().start.index) break;
    const binds = scope.findAll({
      rule: {
        any: [
          { kind: "identifier", inside: { kind: "variable_declarator", field: "name" } },
          { kind: "identifier", inside: { kind: "required_parameter" } },
          { kind: "shorthand_property_identifier_pattern" },
          { kind: "identifier", inside: { kind: "formal_parameters" } },
        ],
      },
    });
    if (binds.some((bound) => names.has(bound.text()))) return true;
  }
  return false;
}

/** A route a URL names: the `to`, and each param with the expression or text that fills it. */
interface RouteTarget {
  to: string;
  params: [name: string, value: string | SgNode][];
}

/**
 * The page route a built URL names, or null when it isn't shown to be one: an absolute path with
 * no query or hash, each interpolated expression a whole segment, matching one page (the one
 * with the most static segments in common, as Next.js picks).
 */
function routeOfUrl(url: BuiltUrl, pages: readonly string[]): RouteTarget | null {
  const holes: SgNode[] = [];
  let path = "";
  for (const piece of url.pieces) {
    if (typeof piece === "string") path += piece;
    else {
      path += `\u0000${holes.length}\u0000`;
      holes.push(piece);
    }
  }
  if (!path.startsWith("/") || path.startsWith("//") || /[?#]/.test(path))
    return null;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  const segments: (string | SgNode)[] = [];
  for (const segment of path === "/" ? [] : path.slice(1).split("/")) {
    const hole = /^\u0000(\d+)\u0000$/.exec(segment);
    if (hole) segments.push(holes[Number(hole[1])]!);
    else if (!segment || segment.includes("\u0000")) return null;
    else segments.push(segment);
  }
  let best: { target: RouteTarget; score: number } | null = null;
  let tied = false;
  for (const to of pages) {
    const parts = to === "/" ? [] : to.slice(1).split("/");
    if (parts.length !== segments.length) continue;
    if (parts.some((part) => part === "$" || part.startsWith("{"))) continue;
    const params: RouteTarget["params"] = [];
    let score = 0;
    const matches = parts.every((part, i) => {
      const segment = segments[i]!;
      if (part.startsWith("$")) {
        // The router interpolates a param with encodeURIComponent: a written segment it would spell otherwise
        // (`..%2F..` as `..%252F..`, `+` as `%2B`) would be another URL than the href's, so the href stays.
        if (typeof segment === "string" && encodeURIComponent(segment) !== segment) return false;
        params.push([part.slice(1), segment]);
        return true;
      }
      score++;
      return segment === part;
    });
    if (!matches) continue;
    if (best && best.score === score) tied = true;
    else if (!best || score > best.score) {
      best = { target: { to, params }, score };
      tied = false;
    }
  }
  return best && !tied ? best.target : null;
}

/** `to: "/a/$id", params: { id: x }` as object properties (`asProps`: as JSX attributes). */
function routeTargetText(target: RouteTarget, asProps = false): string {
  const params = target.params.map(([name, value]) => {
    const text = typeof value === "string" ? JSON.stringify(value) : paramText(value);
    const key = /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);
    return text === name ? name : `${key}: ${text}`;
  });
  const object = `{ ${params.join(", ")} }`;
  if (asProps)
    return `to="${target.to}"${params.length ? ` params={${object}}` : ""}`;
  return `to: "${target.to}"${params.length ? `, params: ${object}` : ""}`;
}

/** A type that is `string`, or a union of strings. */
const STRING_TYPE = /^(string|"[^"]*")(\s*\|\s*(string|"[^"]*"))*$/;

/** A param's value: the expression as a string, inside `String()` unless the checker says it is one. The router encodes it, so an `encodeURIComponent()` around it goes. */
function paramText(value: SgNode): string {
  if (value.kind() === "call_expression") {
    const callee = value.field("function")?.text();
    const args = value.field("arguments")?.children().filter((c) => c.isNamed());
    if (callee === "encodeURIComponent" && args?.length === 1)
      return paramText(args[0]!);
  }
  if (value.kind() === "string" || value.kind() === "template_string")
    return value.text();
  let type: string | undefined;
  try {
    type = types("tsx").typeOf.get(value);
  } catch {
    type = undefined;
  }
  return type && STRING_TYPE.test(type)
    ? value.text()
    : `String(${value.text()})`;
}

/** A call site that may go native, kept apart until the `const`s its URL was read through are settled. */
interface UrlSite {
  /** The URL expression. */
  url: SgNode;
  built: BuiltUrl | null;
  target: RouteTarget | null;
  /** Set when the URL is a prop every caller fills with a page route: the expression itself is the `to`. */
  prop: PropRoutes | null;
}

function urlSite(url: SgNode, flow: Flow, pages: readonly string[]): UrlSite {
  const built = builtUrl(url, flow);
  return {
    url,
    built,
    target: built ? routeOfUrl(built, pages) : null,
    prop: built ? null : propRoutes(url, flow, pages),
  };
}

const proven = (site: UrlSite | null | undefined) =>
  Boolean(site && (site.target || site.prop));

/** A prop that only ever holds page routes: the routes, and the `string` in its type to narrow to them. */
interface PropRoutes {
  paths: string[];
  type: SgNode;
}

/**
 * A URL that is a prop of the component around it, when the call graph shows every caller passing
 * a page route without params, and the prop is read nowhere else. The prop's `string` type then
 * narrows to those routes, so `to={href}` type-checks and a new caller can't pass anything else.
 */
function propRoutes(
  url: SgNode,
  flow: Flow,
  pages: readonly string[],
): PropRoutes | null {
  if (url.kind() !== "identifier") return null;
  const read = flow.sources.get(url);
  if (read?.length !== 1 || read[0]!.kind !== "parameter" || read[0]!.index !== 0)
    return null;
  const binding = read[0]!.node;
  const pattern = binding.parent();
  const parameter = pattern?.parent();
  if (
    binding.kind() !== "shorthand_property_identifier_pattern" ||
    pattern?.kind() !== "object_pattern" ||
    parameter?.kind() !== "required_parameter"
  )
    return null;
  if ((flow.uses.get(binding) ?? []).length !== 1) return null;
  const component = parameter.ancestors().find((a) => kindIn(a, FUNCTION_KINDS));
  const name =
    component?.field("name") ??
    (component?.parent()?.kind() === "variable_declarator"
      ? component.parent()!.field("name")
      : null);
  const type = propStringType(parameter, binding.text());
  if (!component || !name || !type) return null;

  // The component's callers are its references (through imports, aliases and re-exports): each has
  // to render it (`<Component ...>`), so every place it is used is one of these call sites. A call
  // graph would give the same sites, but building it for the whole repository took codemod-app's
  // run ~180 s for this one question.
  const passedAlong = /^(jsx_closing_element|import_specifier|export_specifier)$/;
  const rendered = (symbols("tsx").references.get(name) ?? []).filter(
    (use) =>
      !passedAlong.test(String(use.node.kind())) &&
      !passedAlong.test(String(use.node.parent()?.kind())) &&
      // The declaration itself, told apart by file and span (another file's use can start at the same offset).
      !(
        fileOf(use.node) === fileOf(name) &&
        use.node.range().start.index === name.range().start.index &&
        use.node.range().end.index === name.range().end.index
      ),
  );
  const renders = rendered.every((use) =>
    /^jsx_(opening|self_closing)_element$/.test(String(use.node.parent()?.kind())),
  );
  if (!rendered.length || !renders) return null;
  const calls = rendered.map((use) => ({ site: use.node.parent()! }));

  const paths = new Set<string>();
  for (const { site } of calls) {
    const tag = site.kind() === "jsx_element" ? site.field("open_tag")! : site;
    let passed: SgNode | undefined;
    for (const attribute of tag.children()) {
      if (attribute.kind() === "jsx_expression") return null;
      if (attribute.kind() !== "jsx_attribute") continue;
      if (attribute.child(0)!.text() !== binding.text()) continue;
      const value = attribute.children().find((c, i) => i > 0 && c.isNamed());
      passed =
        value?.kind() === "jsx_expression"
          ? value.children().find((c) => c.isNamed())
          : value;
    }
    const built = passed ? builtUrl(passed, flow) : null;
    const target = built && !built.through.length ? routeOfUrl(built, pages) : null;
    if (!target || target.params.length) return null;
    paths.add(target.to);
  }
  return { paths: [...paths].sort(), type };
}

/** The `string` of `{ name: string }` in a destructured parameter's type, written inline or as an interface or type alias of the module. */
function propStringType(parameter: SgNode, name: string): SgNode | null {
  let type = parameter
    .field("type")
    ?.children()
    .find((child) => child.isNamed());
  if (type?.kind() === "type_identifier") {
    const declared = symbols("tsx").definition.get(type)?.[0];
    const declaration =
      declared?.kind === "local"
        ? [declared.node, ...declared.node.ancestors()].find((a) =>
            /^(interface_declaration|type_alias_declaration)$/.test(String(a.kind())),
          )
        : undefined;
    type =
      declaration?.kind() === "interface_declaration"
        ? (declaration.field("body") ?? undefined)
        : (declaration?.field("value") ?? undefined);
  }
  if (!type || !/^(object_type|interface_body)$/.test(String(type.kind())))
    return null;
  for (const member of type.children()) {
    if (member.kind() !== "property_signature") continue;
    if (member.field("name")?.text() !== name) continue;
    const declared = member
      .field("type")
      ?.children()
      .find((child) => child.isNamed());
    return declared?.text() === "string" && !member.text().includes("?")
      ? declared
      : null;
  }
  return null;
}

const within = (inner: SgNode, outer: SgNode) =>
  inner.range().start.index >= outer.range().start.index &&
  inner.range().end.index <= outer.range().end.index;

/**
 * A URL read through a `const` can only become `to` and `params` when every read of that `const`
 * does, and then the `const` goes: otherwise it would be left unused, or two spellings of one
 * URL would drift. Demotes the sites that can't, and returns the declarations to remove.
 */
function settleConstants(sites: UrlSite[]): SgNode[] {
  const { references } = symbols("tsx");
  for (let changed = true; changed; ) {
    changed = false;
    const proven = sites.filter((site) => site.target);
    for (const site of proven) {
      const every = site.built!.through.every((name) => {
        const statement = name.parent()!.parent()!;
        const exported = statement.parent()?.kind() === "export_statement";
        const reads = references.get(name) ?? [];
        return (
          !exported &&
          reads.every(
            (read) =>
              read.node.range().start.index === name.range().start.index ||
              proven.some((other) => within(read.node, other.url)) ||
              proven.some((other) =>
                other.built!.through.some((via) => within(read.node, via.parent()!)),
              ),
          )
        );
      });
      if (every) continue;
      site.target = null;
      changed = true;
    }
  }
  const gone = new Map<number, SgNode>();
  for (const site of sites) {
    if (!site.target) continue;
    for (const name of site.built!.through) {
      const statement = name.parent()!.parent()!;
      const declarators = statement
        .children()
        .filter((child) => child.kind() === "variable_declarator");
      if (declarators.length !== 1) continue;
      gone.set(statement.range().start.index, statement);
    }
  }
  return [...gone.values()];
}

const LINK_PROPS_NEXT_ONLY = new Set([
  "as",
  "shallow",
  "passHref",
  "legacyBehavior",
  "locale",
  "onNavigate",
]);

/** One `<Link>` element: its tags, and how its props map to TanStack Router's when they all do. */
interface LinkSite {
  tags: SgNode[];
  site: UrlSite | null;
  /** Edits for props other than href: `scroll` to `resetScroll`, `prefetch={false}` to `preload={false}`. */
  props: Edit[];
  href: SgNode | null;
  why: string | null;
}

function linkSite(
  element: SgNode,
  flow: Flow,
  pages: readonly string[],
): Omit<LinkSite, "tags"> {
  const kept = (why: string) => ({ site: null, props: [], href: null, why });
  const props: Edit[] = [];
  let href: SgNode | null = null;
  let site: UrlSite | null = null;
  for (const attribute of element.children()) {
    if (attribute.kind() === "jsx_expression") return kept("props spread into the link");
    if (attribute.kind() !== "jsx_attribute") continue;
    const name = attribute.child(0)!;
    const value = attribute.children().find((c, i) => i > 0 && c.isNamed());
    const expression =
      value?.kind() === "jsx_expression"
        ? value.children().find((c) => c.isNamed())
        : value;
    if (LINK_PROPS_NEXT_ONLY.has(name.text()))
      return kept(`a ${name.text()} prop`);
    if (name.text() === "href") {
      if (!expression) return kept("no href value");
      href = attribute;
      site = urlSite(expression, flow, pages);
    } else if (name.text() === "scroll") {
      if (!expression || !/^(true|false)$/.test(expression.text()))
        return kept("a computed scroll prop");
      props.push(replace(name, "resetScroll"));
    } else if (name.text() === "prefetch") {
      if (expression?.text() === "false") props.push(replace(name, "preload"));
      else if (!expression || /^(true|null|"auto")$/.test(expression.text()))
        props.push(remove(attribute));
      else return kept("a computed prefetch prop");
    }
  }
  if (!href || !site) return kept("no href");
  return { site, props, href, why: null };
}

/** The local names a module imports from `specifier` with a plain import, by imported name (`default` for the default). */
function importedFrom(
  root: SgNode,
  specifier: string,
): { statement: SgNode; names: Map<string, SgNode>; plain: boolean }[] {
  const found = [];
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    if (source?.text().slice(1, -1) !== specifier) continue;
    const names = new Map<string, SgNode>();
    let plain = !/^import\s+type\b/.test(statement.text());
    const clause = statement.children().find((c) => c.kind() === "import_clause");
    for (const part of clause?.children() ?? []) {
      if (part.kind() === "identifier") names.set("default", part);
      else if (part.kind() === "namespace_import") plain = false;
      else if (part.kind() === "named_imports") {
        for (const one of part.children()) {
          if (one.kind() !== "import_specifier") continue;
          const imported = one.field("name")!;
          const local = one.field("alias") ?? imported;
          if (/^type\s/.test(one.text())) continue;
          names.set(imported.text(), local);
        }
      }
    }
    found.push({ statement, names, plain });
  }
  return found;
}

/** The uses of an imported name in its module, without the import itself. */
function usesOf(name: SgNode): SgNode[] {
  const start = name.range().start.index;
  return (symbols("tsx").references.get(name) ?? [])
    .map((edge) => edge.node)
    .filter(
      (node) =>
        fileOf(node) === fileOf(name) && node.range().start.index !== start,
    );
}

/** The call a use of a function name makes, or null when the name is used another way. */
function callOf(use: SgNode): SgNode | null {
  const call = use.parent();
  if (call?.kind() !== "call_expression") return null;
  return call.field("function")?.range().start.index === use.range().start.index
    ? call
    : null;
}

const argumentsOf = (call: SgNode) =>
  call
    .field("arguments")
    ?.children()
    .filter((child) => child.isNamed()) ?? [];

/** `void ` before a call that now returns a promise nobody waits for, where the call stood alone. */
function floating(call: SgNode): string {
  const parent = call.parent();
  if (parent?.kind() === "expression_statement") return "void ";
  const isBody =
    parent?.kind() === "arrow_function" &&
    parent.field("body")?.range().start.index === call.range().start.index;
  return isBody ? "void " : "";
}

/** `{ scroll: false }` as `, resetScroll: false`; null for options this can't carry over. */
function navigateOptions(options: SgNode | undefined): string | null {
  if (!options) return "";
  if (options.kind() !== "object") return null;
  const pairs = options.children().filter((child) => child.isNamed());
  if (pairs.length === 0) return "";
  if (pairs.length !== 1 || pairs[0]!.kind() !== "pair") return null;
  const key = pairs[0]!.field("key")?.text();
  const value = pairs[0]!.field("value")?.text() ?? "";
  if (key !== "scroll" || !/^(true|false)$/.test(value)) return null;
  return `, resetScroll: ${value}`;
}

const HOOK_CALL = /^(React\.)?use[A-Z]\w*$/;

/** One `useRouter()` call, with every use of the router it returns classified. */
interface RouterSite {
  call: SgNode;
  name: SgNode;
  navigations: { call: SgNode; replace: boolean; site: UrlSite; options: string }[];
  refreshes: SgNode[];
  backs: SgNode[];
  dependencies: SgNode[];
}

/**
 * A `useRouter()` call whose router is only used to push, replace, refresh or go back (dataflow:
 * every read of the variable is one of those calls, or a hook's dependency list). Otherwise why not.
 */
function routerSite(
  call: SgNode,
  flow: Flow,
  pages: readonly string[],
): RouterSite | string {
  const declarator = call.parent();
  const name = declarator?.field("name");
  if (declarator?.kind() !== "variable_declarator" || name?.kind() !== "identifier")
    return "the router isn't kept in a variable";
  const assigned = flow.uses.get(call) ?? [];
  if (assigned.length !== 1 || assigned[0]!.via !== "assign")
    return "the router is used as a value";
  const site: RouterSite = {
    call,
    name,
    navigations: [],
    refreshes: [],
    backs: [],
    dependencies: [],
  };
  for (const { node: read, via } of flow.uses.get(name) ?? []) {
    if (via !== "read") return "the router is used as a value";
    const parent = read.parent()!;
    const list = parent.parent();
    if (
      parent.kind() === "array" &&
      list?.kind() === "arguments" &&
      HOOK_CALL.test(list.parent()?.field("function")?.text() ?? "")
    ) {
      site.dependencies.push(read);
      continue;
    }
    const method = parent.kind() === "member_expression" ? parent.field("property")?.text() : null;
    const made = method ? callOf(parent) : null;
    if (!made) return "the router is used as a value";
    const args = argumentsOf(made);
    if (method === "refresh" && args.length === 0) site.refreshes.push(made);
    else if (method === "back" && args.length === 0) site.backs.push(made);
    else if ((method === "push" || method === "replace") && args.length >= 1 && args.length <= 2) {
      const options = navigateOptions(args[1]);
      if (options === null) return `router.${method}() options other than scroll`;
      site.navigations.push({
        call: made,
        replace: method === "replace",
        site: urlSite(args[0]!, flow, pages),
        options,
      });
    } else return `router.${method}()`;
  }
  return site;
}

/** A `notFound()`, `redirect()` or `permanentRedirect()` call that stands alone or is returned, as the statement to replace. */
function throwable(call: SgNode): SgNode | null {
  const parent = call.parent();
  if (parent?.kind() === "expression_statement") return parent;
  if (parent?.kind() === "return_statement") return parent;
  return null;
}

/** What `nativeNavigation` changed in one module. */
interface NativeNavigation {
  edits: Edit[];
  /** Import statements this rewrote in full: `rewriteModules` leaves their specifiers alone. */
  rewrittenImports: SgNode[];
  /** Whether the module still imports next/link or next/navigation (now the stand-ins). */
  keeps: { link: boolean; navigation: boolean };
  report: NavigationReport;
}

/**
 * next/link and next/navigation call sites written with TanStack Router's own API where that is
 * shown to do the same: `<Link href>` as `<Link to params>` when the URL names a page route,
 * `useRouter()` as `useNavigate()` or the visible-page refresh helper and `history.back()` when the
 * router is used for nothing else, `notFound()` and `redirect()` as the router's thrown values.
 * Every other call site keeps the stand-in, and so does a whole module that a test loads with
 * the Next.js module mocked.
 */
function nativeNavigation(
  root: SgNode,
  file: string,
  supportDir: string,
  facts: NavigationFacts,
): NativeNavigation {
  const report = emptyNavigationReport();
  const keep = (why: string, count = 1) => {
    if (count) report.kept[why] = (report.kept[why] ?? 0) + count;
  };
  const flow = dataflow("tsx");
  const edits: Edit[] = [];
  const rewrittenImports: SgNode[] = [];
  const routerNames = new Set<string>();
  const taken = (name: string) =>
    root.find({ rule: { kind: "identifier", regex: `^${name}$` } }) !== null;
  const moduleStays = facts.serverActions
    ? "a server action module, rewritten as server functions"
    : importedFrom(root, ROUTER_PACKAGE).length > 0
      ? "the module already imports TanStack Router"
      : null;

  const linkImports = importedFrom(root, LINK_MODULE).filter(
    (found) => found.plain && found.names.has("default"),
  );
  const links: LinkSite[] = [];
  let otherLinkUses = 0;
  const linkName = linkImports[0]?.names.get("default");
  if (linkName) {
    const tags = new Map<number, LinkSite>();
    for (const use of usesOf(linkName)) {
      const tag = use.parent()!;
      if (tag.kind() === "jsx_closing_element") {
        const open = tag.parent()!.field("open_tag")!;
        tags.get(open.range().start.index)?.tags.push(use);
      } else if (
        tag.kind() === "jsx_opening_element" ||
        tag.kind() === "jsx_self_closing_element"
      ) {
        const found = tags.get(tag.range().start.index);
        if (found) found.tags.push(use);
        else {
          const link = { tags: [use], ...linkSite(tag, flow, facts.pages) };
          tags.set(tag.range().start.index, link);
          links.push(link);
        }
      } else otherLinkUses++;
    }
    const blocked = moduleStays
      ? moduleStays
      : linkImports.length > 1
        ? "next/link imported twice"
        : facts.mockedLink.has(file)
          ? "a test mocks next/link for this module"
          : facts.loadedByTests.has(file)
            ? "a test loads this module, and may render it without a router"
            : null;
    if (blocked)
      for (const link of links) {
        link.why ??= blocked;
        if (link.site) link.site.target = link.site.prop = null;
      }
  }

  const navigationImports = importedFrom(root, NAVIGATION_MODULE).filter(
    (found) => found.plain,
  );
  const navigationBlocked = moduleStays
    ? moduleStays
    : navigationImports.length > 1
      ? "next/navigation imported twice"
      : facts.mockedNavigation.has(file)
        ? "a test mocks next/navigation for this module"
        : null;
  const imported = navigationImports[0]?.names ?? new Map<string, SgNode>();

  const routers: RouterSite[] = [];
  const useRouterName = imported.get("useRouter");
  let useRouterKept = 0;
  if (useRouterName) {
    for (const use of usesOf(useRouterName)) {
      const call = callOf(use);
      const found = call
        ? (navigationBlocked ?? routerSite(call, flow, facts.pages))
        : "useRouter is used as a value";
      if (typeof found === "string") {
        keep(`useRouter(): ${found}`);
        useRouterKept++;
        if (call) {
          const kept = call.parent()?.field("name");
          const pushes = kept?.kind() === "identifier"
            ? (flow.uses.get(kept) ?? []).filter(({ node }) =>
                /^(push|replace)$/.test(node.parent()?.field("property")?.text() ?? ""),
              ).length
            : 0;
          report.navigate.standIn += pushes;
        }
      } else routers.push(found);
    }
  }

  const sites: UrlSite[] = [
    ...links.flatMap((link) => (link.site && !link.why ? [link.site] : [])),
    ...routers.flatMap((found) => found.navigations.map((n) => n.site)),
  ];

  type Thrown = { name: string; local: SgNode; calls: { call: SgNode; statement: SgNode; site: UrlSite | null }[] };
  const thrown: Thrown[] = [];
  for (const name of ["notFound", "redirect", "permanentRedirect"]) {
    const local = imported.get(name);
    if (!local) continue;
    const api = name === "notFound" ? "notFound" : "redirect";
    const uses = usesOf(local);
    const calls: Thrown["calls"] = [];
    let why = navigationBlocked;
    if (!why && local.text() !== name) why = "imported under another name";
    for (const use of uses) {
      if (why) break;
      const call = callOf(use);
      const statement = call && throwable(call);
      const args = call ? argumentsOf(call) : [];
      if (!call) why = `${name} is used as a value`;
      else if (!statement) why = `${name}() inside an expression`;
      else if (args.length !== (name === "notFound" ? 0 : 1))
        why = name === "notFound" ? "notFound() with arguments" : `${name}() with a redirect type`;
      else
        calls.push({
          call,
          statement,
          site: name === "notFound" ? null : urlSite(args[0]!, flow, facts.pages),
        });
    }
    if (why) {
      keep(`${name}(): ${why}`, uses.length);
      report[api].standIn += uses.length;
      continue;
    }
    thrown.push({ name, local, calls });
    sites.push(...calls.flatMap(({ site }) => (site ? [site] : [])));
  }
  const redirectStays =
    imported.has("redirect") && !thrown.some((t) => t.name === "redirect");
  const permanent = thrown.findIndex((t) => t.name === "permanentRedirect");
  if (permanent >= 0 && redirectStays) {
    const [stays] = thrown.splice(permanent, 1);
    keep("permanentRedirect(): redirect() stays on the stand-in here", stays!.calls.length);
    report.redirect.standIn += stays!.calls.length;
  }

  const onlyNavigates = (found: RouterSite) =>
    !found.refreshes.length && !found.backs.length;
  if (useRouterKept)
    for (const found of routers.filter((one) => !onlyNavigates(one))) {
      keep("useRouter(): another useRouter() here stays, and the names clash");
      report.navigate.standIn += found.navigations.length;
      for (const { site } of found.navigations) site.target = site.prop = null;
      routers.splice(routers.indexOf(found), 1);
      useRouterKept++;
    }
  let removedConstants = settleConstants(sites);
  const linkLocal = linkName?.text() ?? "Link";
  const goesNative = (link: LinkSite) => !link.why && proven(link.site);
  const namesClash = linkLocal !== "Link" || taken("NextLink");
  if (
    namesClash &&
    links.some(goesNative) &&
    (otherLinkUses > 0 || !links.every(goesNative))
  ) {
    for (const link of links.filter(goesNative))
      link.why = "other links here stay, and the names clash";
    for (const link of links)
      if (link.site) link.site.target = link.site.prop = null;
    removedConstants = settleConstants(sites);
  }
  for (const statement of removedConstants) edits.push(remove(statement));

  const nativeLinks = links.filter(goesNative);
  const keptLinks = links.filter((link) => !goesNative(link));
  for (const link of keptLinks)
    keep(`<Link>: ${link.why ?? "the href isn't shown to be a page route"}`);
  report.link.native += nativeLinks.length;
  report.link.standIn += keptLinks.length;
  const linkStays = keptLinks.length > 0 || otherLinkUses > 0;
  const standInLink = linkStays && nativeLinks.length ? "NextLink" : linkLocal;
  const narrowed = (site: UrlSite) =>
    replace(site.prop!.type, site.prop!.paths.map((path) => `"${path}"`).join(" | "));
  for (const link of nativeLinks) {
    const site = link.site!;
    const to = site.target
      ? routeTargetText(site.target, true)
      : `to={${site.url.text()}}`;
    edits.push(replace(link.href!, to), ...link.props);
    if (site.prop) edits.push(narrowed(site));
  }
  if (nativeLinks.length && linkStays) {
    for (const link of keptLinks)
      for (const tag of link.tags) edits.push(replace(tag, standInLink));
    for (const use of usesOf(linkName!)) {
      const parent = String(use.parent()!.kind());
      if (!/^jsx_(opening|closing|self_closing)_element$/.test(parent))
        edits.push(replace(use, standInLink));
    }
  }

  let refreshName = "refreshVisiblePage";
  for (let suffix = 2; taken(refreshName); suffix++) refreshName = `refreshVisiblePage${suffix}`;
  const hasRefresh = routers.some((found) => found.refreshes.length > 0);
  for (const found of routers) {
    const navigates = onlyNavigates(found);
    const wanted = navigates ? "navigate" : found.name.text();
    const local =
      navigates && found.name.text() !== wanted && taken(wanted)
        ? found.name.text()
        : wanted;
    const navigate = navigates ? local : `${local}.navigate`;
    const hook = navigates ? "useNavigate" : "useRouter";
    edits.push(replace(found.call.field("function")!, hook));
    routerNames.add(hook);
    if (local !== found.name.text()) {
      edits.push(replace(found.name, local));
      for (const dependency of found.dependencies) edits.push(replace(dependency, local));
    }
    for (const { call, replace: replaces, site, options } of found.navigations) {
      const where = site.target
        ? routeTargetText(site.target)
        : site.prop
          ? `to: ${site.url.text()}`
          : site.url.kind() === "identifier" && site.url.text() === "href"
            ? "href"
            : `href: ${site.url.text()}`;
      const how = `${replaces ? ", replace: true" : ""}${options}`;
      edits.push(replace(call, `${floating(call)}${navigate}({ ${where}${how} })`));
      if (site.prop) edits.push(narrowed(site));
      report.navigate[proven(site) ? "typed" : "href"]++;
    }
    for (const call of found.refreshes)
      edits.push(replace(call, `${floating(call)}${refreshName}(${local})`));
    for (const call of found.backs) edits.push(replace(call, `${local}.history.back()`));
    report.useRouter.native++;
  }
  report.useRouter.standIn += useRouterKept;

  for (const { name, calls } of thrown) {
    for (const { statement, site } of calls) {
      const semicolon = statement.text().trimEnd().endsWith(";") ? ";" : "";
      const status = name === "permanentRedirect" ? ", statusCode: 308" : "";
      const value =
        name === "notFound"
          ? "notFound()"
          : `redirect({ ${site!.target ? routeTargetText(site!.target) : site!.prop ? `to: ${site!.url.text()}` : `href: ${site!.url.text()}`}${status} })`;
      edits.push(replace(statement, `throw ${value}${semicolon}`));
      if (site?.prop) edits.push(narrowed(site));
    }
    routerNames.add(name === "notFound" ? "notFound" : "redirect");
    report[name === "notFound" ? "notFound" : "redirect"].native += calls.length;
  }

  const fromRouter = [...routerNames];
  if (nativeLinks.length)
    fromRouter.push(linkLocal === "Link" || linkStays ? "Link" : `Link as ${linkLocal}`);
  const routerImport = fromRouter.length
    ? `import { ${fromRouter.sort().join(", ")} } from "${ROUTER_PACKAGE}";` +
      (hasRefresh
        ? `\nimport { ${refreshName === "refreshVisiblePage" ? refreshName : `refreshVisiblePage as ${refreshName}`} } from "${relativeImport(file, `${supportDir}/shallow-history.ts`)}";`
        : "")
    : null;
  let routerImported = false;
  const putRouterImport = (statement: SgNode, rest = "") => {
    const text = routerImported ? rest : `${routerImport}${rest && "\n"}${rest}`;
    edits.push(text ? replace(statement, text) : remove(statement));
    rewrittenImports.push(statement);
    routerImported = true;
  };
  let linkStandInImported = false;
  if (linkImports.length && nativeLinks.length) {
    const { statement, names } = linkImports[0]!;
    const others = [...names].filter(([name]) => name !== "default");
    if (linkStays) edits.push(replace(linkName!, standInLink));
    else if (!others.length) putRouterImport(statement);
    else {
      const list = others.map(([name, local]) =>
        name === local.text() ? name : `${name} as ${local.text()}`,
      );
      const specifier = mappedSpecifier(file, LINK_MODULE, supportDir)!;
      putRouterImport(statement, `import { ${list.join(", ")} } from "${specifier}";`);
      linkStandInImported = true;
    }
  }
  if (navigationImports.length) {
    const { statement, names } = navigationImports[0]!;
    const native = new Set(thrown.map(({ name }) => name));
    if (routers.length && !useRouterKept) native.add("useRouter");
    const typeOnly = statement
      .findAll({ rule: { kind: "import_specifier" } })
      .some((one) => /^type\s/.test(one.text()));
    const stays = [...names.keys()].some((name) => !native.has(name)) || typeOnly;
    if (native.size && !stays) putRouterImport(statement);
    else
      for (const [name, local] of names)
        if (native.has(name)) edits.push(remove(local.parent()!));
  }
  if (routerImport && !routerImported) {
    const anchor = (navigationImports[0] ?? linkImports[0])!.statement;
    edits.push(insertAfter(anchor, routerImport));
  }
  const stillNames = (specifier: string) =>
    specifierStrings(root).some(
      (string) =>
        string.text().slice(1, -1) === specifier &&
        !rewrittenImports.some((statement) => within(string, statement)),
    );
  const keeps = {
    link: linkStandInImported || stillNames(LINK_MODULE),
    navigation: stillNames(NAVIGATION_MODULE),
  };
  return { edits, rewrittenImports, keeps, report };
}

const ROUTER_MODULE =
  /^next\/dist\/shared\/lib\/app-router-context(\.shared-runtime)?(\.js)?$/;
const HOOKS_MODULE =
  /^next\/dist\/shared\/lib\/hooks-client-context(\.shared-runtime)?(\.js)?$/;
/** Quick test of a file's text before parsing it. */
const ROUTER_CONTEXT_IMPORT =
  /["']next\/dist\/shared\/lib\/(app-router-context|hooks-client-context)/;

type Context = "router" | "pathname" | "search";
const CONTEXTS: Record<string, { module: RegExp; context: Context }> = {
  AppRouterContext: { module: ROUTER_MODULE, context: "router" },
  PathnameContext: { module: HOOKS_MODULE, context: "pathname" },
  SearchParamsContext: { module: HOOKS_MODULE, context: "search" },
};

const FUNCTION_KINDS = [
  "arrow_function",
  "function_expression",
  "function",
  "function_declaration",
];
const TEST_CALLBACK =
  /^((it|test)(\.(only|skip|todo|concurrent|sequential|fails|each|for|runIf|skipIf))*|beforeEach|beforeAll|afterEach|afterAll)$/;

class Unsupported extends Error {
  readonly node: SgNode;
  constructor(node: SgNode, why: string) {
    super(why);
    this.node = node;
  }
}

interface TestEdit {
  start: number;
  end: number;
  text: string;
}

/** jssg ranges count UTF-8 bytes; JavaScript strings count UTF-16 units. */
function indexer(text: string): (byte: number) => number {
  if (!/[^\x00-\x7f]/.test(text)) return (byte) => byte;
  const offsets: number[] = [];
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.codePointAt(i)!;
    offsets[bytes] = i;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (code >= 0x10000) i++;
  }
  offsets[bytes] = text.length;
  return (byte) => offsets[byte] ?? text.length;
}

const unquote = (node: SgNode | null | undefined) => node?.text().slice(1, -1);
const kindIn = (node: SgNode, kinds: readonly string[]) =>
  kinds.includes(String(node.kind()));
/** An element's children other than its tags and the whitespace between them. */
const uiChildren = (element: SgNode) =>
  element
    .children()
    .filter(
      (c) =>
        !kindIn(c, ["jsx_opening_element", "jsx_closing_element"]) &&
        !(c.kind() === "jsx_text" && !c.text().trim()),
    );
const named = (node: SgNode) =>
  node.children().filter((c) => c.isNamed() && c.kind() !== "comment");
const unwrap = (node: SgNode): SgNode =>
  node.kind() === "parenthesized_expression" ? unwrap(named(node)[0]!) : node;

/** The test's router: push and replace that go to window.history, and methods that do nothing. */
function checkRouter(value: SgNode): void {
  if (value.kind() !== "object")
    throw new Unsupported(
      value,
      "the router isn't an object literal, so the migration can't tell what it does",
    );
  const methods = new Map<string, SgNode>();
  for (const member of named(value)) {
    if (member.kind() === "pair")
      methods.set(member.field("key")!.text(), unwrap(member.field("value")!));
    else if (member.kind() === "method_definition")
      methods.set(member.field("name")!.text(), member);
    else if (member.kind() === "shorthand_property_identifier")
      methods.set(member.text(), member);
    else
      throw new Unsupported(
        member,
        "the router has members the migration can't read",
      );
  }
  for (const [name, fn] of methods) {
    if (name === "bfcacheId") continue;
    if (name === "push" || name === "replace") {
      if (!historyCall(fn, name === "push" ? "pushState" : "replaceState")) {
        throw new Unsupported(
          fn,
          `the router's ${name} isn't \`(href) => window.history.${name === "push" ? "pushState" : "replaceState"}(state, "", href)\`; a mock the test checks needs a hand-written router`,
        );
      }
    } else if (
      ["back", "forward", "refresh", "prefetch", "hmrRefresh"].includes(name)
    ) {
      if (!noop(fn) && !historyCall(fn, name))
        throw new Unsupported(
          fn,
          `the router's ${name} does something the migration can't carry over`,
        );
    } else {
      throw new Unsupported(
        fn,
        `the router has a ${name} the migration doesn't know`,
      );
    }
  }
  if (!methods.has("push") || !methods.has("replace"))
    throw new Unsupported(
      value,
      "the router has no push or replace that goes to window.history",
    );
}

function body(fn: SgNode): SgNode | null {
  if (!kindIn(fn, [...FUNCTION_KINDS, "method_definition"])) return null;
  const block = fn.field("body");
  if (!block) return null;
  if (block.kind() !== "statement_block") return block;
  const statements = named(block);
  if (statements.length === 0) return block;
  if (
    statements.length === 1 &&
    statements[0]!.kind() === "expression_statement"
  )
    return named(statements[0]!)[0] ?? null;
  return null;
}

function noop(fn: SgNode): boolean {
  const b = body(fn);
  return Boolean(
    b && (b.kind() === "statement_block" || b.kind() === "undefined"),
  );
}

/** `(href) => window.history.pushState(x, "", href)` (method `pushState`), or `() => window.history.back()`. */
function historyCall(fn: SgNode, method: string): boolean {
  const call = body(fn);
  if (!call || call.kind() !== "call_expression") return false;
  if (
    !/^(window\.)?history\.\w+$/.test(call.field("function")!.text()) ||
    !call.field("function")!.text().endsWith(`.${method}`)
  )
    return false;
  const args = named(call.field("arguments")!);
  if (method === "pushState" || method === "replaceState") {
    const params = named(fn.field("parameters") ?? fn).filter(
      (p) => p.kind() !== "type_annotation",
    );
    const first =
      fn.field("parameter")?.text() ??
      params[0]?.text().replace(/\s*[:?].*$/s, "");
    return args.length === 3 && Boolean(first) && args[2]!.text() === first;
  }
  return args.length === 0;
}

/** The value={...} expression of a provider element, the only attribute it may have. */
function providerValue(element: SgNode): SgNode {
  const open =
    element.field("open_tag") ??
    element.children().find((c) => c.kind() === "jsx_opening_element")!;
  const attributes = open
    .children()
    .filter(
      (c) => c.kind() === "jsx_attribute" || c.kind() === "jsx_expression",
    );
  const value =
    attributes.length === 1 &&
    attributes[0]!.kind() === "jsx_attribute" &&
    named(attributes[0]!)[0]?.text() === "value"
      ? named(attributes[0]!)[1]
      : undefined;
  const expression =
    value?.kind() === "jsx_expression"
      ? named(value)[0]
      : value?.kind() === "string"
        ? value
        : undefined;
  if (!expression)
    throw new Unsupported(
      element,
      "a router context provider takes only value={...} here",
    );
  return unwrap(expression);
}

const tagName = (element: SgNode) =>
  (
    element.field("open_tag") ??
    element.children().find((c) => c.kind() === "jsx_opening_element")
  )
    ?.field("name")
    ?.text();

/** The content between an element's tags: its one element child as written, else a fragment of them all. */
function innerUi(
  element: SgNode,
  at: (byte: number) => number,
  text: string,
): string {
  const children = uiChildren(element);
  if (
    children.length === 1 &&
    kindIn(children[0]!, ["jsx_element", "jsx_self_closing_element"])
  )
    return children[0]!.text();
  const open =
    element.field("open_tag") ??
    element.children().find((c) => c.kind() === "jsx_opening_element")!;
  const close =
    element.field("close_tag") ??
    element.children().find((c) => c.kind() === "jsx_closing_element")!;
  return `<>${text.slice(at(open.range().end.index), at(close.range().start.index))}</>`;
}

interface RouterTestMigration {
  /** The new text; undefined when the file is left as it is. */
  text?: string;
  flagged: Flag[];
}

/**
 * A test file whose render() calls mount Next.js's router contexts, rendering under
 * `nextRouterTestUi` (imported from `helper`) instead. Null when the file doesn't import them.
 */
function migrateRouterTest(
  path: string,
  text: string,
  helper: string,
): RouterTestMigration | null {
  if (!ROUTER_CONTEXT_IMPORT.test(text)) return null;
  const root = parse({ text, path, language: "tsx" }).root();
  try {
    return { text: convert(root, text, helper), flagged: [] };
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    return {
      flagged: [
        {
          file: path,
          line: error.node.range().start.line + 1,
          why: `test mounts Next.js's router contexts and was left as it is: ${error.message}`,
        },
      ],
    };
  }
}

function convert(
  root: SgNode,
  text: string,
  helper: string,
): string | undefined {
  const at = indexer(text);
  const edits: TestEdit[] = [];
  const replaceNode = (node: SgNode, replacement: string) =>
    edits.push({
      start: at(node.range().start.index),
      end: at(node.range().end.index),
      text: replacement,
    });
  const insert = (byte: number, insertion: string) =>
    edits.push({ start: at(byte), end: at(byte), text: insertion });

  const providers = new Map<string, Context>();
  const imports: SgNode[] = [];
  const renderNames = new Set<string>();
  for (const statement of root.findAll({
    rule: { kind: "import_statement" },
  })) {
    const source = unquote(statement.field("source"));
    if (!source) continue;
    if (source === "@testing-library/react") {
      for (const specifier of statement.findAll({
        rule: { kind: "import_specifier" },
      })) {
        if (specifier.field("name")!.text() === "render")
          renderNames.add(specifier.field("alias")?.text() ?? "render");
      }
      const namespace = statement.find({ rule: { kind: "namespace_import" } });
      if (namespace) renderNames.add(`${named(namespace)[0]!.text()}.render`);
      continue;
    }
    if (!ROUTER_MODULE.test(source) && !HOOKS_MODULE.test(source)) continue;
    imports.push(statement);
    if (/^import\s+type\b/.test(statement.text()))
      throw new Unsupported(statement, "it imports Next.js's router types");
    const namespace = statement.find({ rule: { kind: "namespace_import" } });
    const specifiers = statement.findAll({
      rule: { kind: "import_specifier" },
    });
    const clause = statement.find({ rule: { kind: "import_clause" } });
    if (clause && named(clause).some((c) => c.kind() === "identifier"))
      throw new Unsupported(
        statement,
        "it imports a default export from Next.js's internals",
      );
    for (const [name, { module, context }] of Object.entries(CONTEXTS)) {
      if (namespace && module.test(source))
        providers.set(`${named(namespace)[0]!.text()}.${name}`, context);
    }
    for (const specifier of specifiers) {
      const name = specifier.field("name")!.text();
      const known = CONTEXTS[name];
      if (
        !known ||
        !known.module.test(source) ||
        /^type\s/.test(specifier.text())
      )
        throw new Unsupported(
          specifier,
          `it imports ${name} from Next.js's internals`,
        );
      providers.set(specifier.field("alias")?.text() ?? name, known.context);
    }
  }
  if (!imports.length) return undefined;

  const importIds = new Set(
    imports.flatMap((s) =>
      s.findAll({ rule: { kind: "identifier" } }).map((n) => n.id()),
    ),
  );
  const locals = new Set(
    [...providers.keys()].map((name) => name.split(".")[0]!),
  );
  for (const id of root.findAll({ rule: { kind: "identifier" } })) {
    if (!locals.has(id.text()) || importIds.has(id.id())) continue;
    const element = id
      .ancestors()
      .find(
        (a) =>
          a.kind() === "jsx_opening_element" ||
          a.kind() === "jsx_closing_element",
      );
    const tag = element?.field("name");
    const inTag =
      tag &&
      id.range().start.index >= tag.range().start.index &&
      id.range().end.index <= tag.range().end.index;
    if (
      !inTag ||
      !tag.text().endsWith(".Provider") ||
      !providers.has(tag.text().slice(0, -".Provider".length))
    ) {
      throw new Unsupported(
        id,
        `it uses ${id.text()} other than as a provider element`,
      );
    }
  }

  const contextOf = (element: SgNode) => {
    const name =
      element.kind() === "jsx_element" ? tagName(element) : undefined;
    return name?.endsWith(".Provider")
      ? providers.get(name.slice(0, -".Provider".length))
      : undefined;
  };
  const elements = root
    .findAll({ rule: { kind: "jsx_element" } })
    .filter((e) => contextOf(e));
  const outermost = elements.filter(
    (e) =>
      !e.ancestors().some((a) => a.kind() === "jsx_element" && contextOf(a)),
  );
  if (!outermost.length)
    throw new Unsupported(
      imports[0]!,
      "it imports the contexts without rendering them",
    );

  const asyncFunctions = new Map<number, SgNode>();
  for (const element of outermost) {
    const values = new Map<Context, SgNode>();
    let inner = element;
    for (;;) {
      const context = contextOf(inner)!;
      if (values.has(context))
        throw new Unsupported(inner, "a context is provided twice");
      values.set(context, providerValue(inner));
      const children = uiChildren(inner);
      if (children.length === 1 && contextOf(children[0]!))
        inner = children[0]!;
      else break;
    }
    if (
      inner
        .findAll({ rule: { kind: "jsx_element" } })
        .some((e) => e.id() !== inner.id() && contextOf(e))
    )
      throw new Unsupported(
        inner,
        "the contexts aren't provided one directly inside another",
      );
    const pathname = values.get("pathname");
    if (!pathname)
      throw new Unsupported(
        element,
        "no PathnameContext gives the router its path",
      );
    const router = values.get("router");
    if (router) checkRouter(router);

    let argument: SgNode = element;
    while (argument.parent()?.kind() === "parenthesized_expression")
      argument = argument.parent()!;
    const call =
      argument.parent()?.kind() === "arguments"
        ? argument.parent()!.parent()
        : null;
    if (
      !call ||
      call.kind() !== "call_expression" ||
      !renderNames.has(call.field("function")!.text()) ||
      named(argument.parent()!)[0]?.id() !== argument.id()
    ) {
      throw new Unsupported(
        element,
        "the contexts aren't the first argument of Testing Library's render()",
      );
    }
    const browser =
      Boolean(router) || /\bwindow\.(location|history)\b/.test(text);
    const search = values.get("search");
    const expression = (node: SgNode) =>
      node.parent()?.kind() === "jsx_attribute"
        ? JSON.stringify(node.text().slice(1, -1))
        : node.text();
    const options = [
      `pathname: ${expression(pathname)}`,
      ...(search ? [`search: ${expression(search)}`] : []),
      `history: ${JSON.stringify(browser ? "browser" : "memory")}`,
    ];
    replaceNode(
      element,
      `await nextRouterTestUi({ ${options.join(", ")} }, ${innerUi(inner, at, text)})`,
    );
    makeAsync(call, root, asyncFunctions, insert, new Set());
  }
  for (const fn of asyncFunctions.values()) {
    if (!fn.text().startsWith("async"))
      insert(fn.range().start.index, "async ");
  }

  for (const statement of imports) {
    const start = statement.range().start.index;
    let end = statement.range().end.index;
    if (text.slice(at(end), at(end) + 1) === "\n") end++;
    edits.push({ start: at(start), end: at(end), text: "" });
  }
  const helperImport = `import { nextRouterTestUi } from ${JSON.stringify(helper)};`;
  const lastImport = root
    .findAll({ rule: { kind: "import_statement" } })
    .filter((s) => !imports.some((i) => i.id() === s.id()))
    .at(-1);
  if (lastImport) insert(lastImport.range().end.index, `\n${helperImport}`);
  else insert(imports[0]!.range().start.index, `${helperImport}\n`);

  let out = text;
  for (const edit of edits.sort((a, b) => b.start - a.start || b.end - a.end))
    out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  return out;
}

/**
 * Makes the function around `node` async, and awaits each call of it when it's a helper of the
 * file, up to the tests that call it. A function the migration can't follow (exported, passed as a
 * value, a describe() body) leaves the file unconverted.
 */
function makeAsync(
  node: SgNode,
  root: SgNode,
  functions: Map<number, SgNode>,
  insert: (byte: number, text: string) => void,
  stack: Set<number>,
): void {
  const fn = node
    .ancestors()
    .find((a) => kindIn(a, [...FUNCTION_KINDS, "method_definition"]));
  if (
    !fn ||
    fn.kind() === "method_definition" ||
    /^(async\s+)?function\s*\*/.test(fn.text())
  )
    throw new Unsupported(
      node,
      "render() isn't in a function the migration can make async",
    );
  if (stack.has(fn.id()))
    throw new Unsupported(node, "render() is in a recursive helper");
  if (functions.has(fn.id())) return;
  functions.set(fn.id(), fn);
  if (fn.text().startsWith("async")) return;
  if (fn.field("return_type"))
    throw new Unsupported(
      fn,
      "the function around render() declares its return type, which an async function changes",
    );
  const parent = fn.parent();
  if (parent?.kind() === "arguments") {
    let callee = parent.parent()?.field("function");
    while (callee?.kind() === "call_expression")
      callee = callee.field("function");
    if (callee && TEST_CALLBACK.test(callee.text())) return;
    throw new Unsupported(
      fn,
      `render() is in a callback of ${callee?.text() ?? "a call"}, which the migration can't make async`,
    );
  }
  const nameNode =
    fn.kind() === "function_declaration"
      ? fn.field("name")
      : parent?.kind() === "variable_declarator"
        ? parent.field("name")
        : null;
  if (!nameNode || nameNode.kind() !== "identifier")
    throw new Unsupported(
      fn,
      "render() is in a function the migration can't follow to its callers",
    );
  if (fn.ancestors().some((a) => a.kind() === "export_statement"))
    throw new Unsupported(
      fn,
      `${nameNode.text()} is exported, so its other callers can't be updated`,
    );
  const name = nameNode.text();
  for (const id of root.findAll({
    rule: { kind: "identifier", regex: `^${name}$` },
  })) {
    if (id.id() === nameNode.id()) continue;
    const call = id.parent();
    if (
      call?.kind() !== "call_expression" ||
      call.field("function")?.id() !== id.id()
    )
      throw new Unsupported(
        id,
        `${name} is used other than called, so it can't become async`,
      );
    const around = call.parent();
    if (around?.kind() !== "await_expression") {
      const wrap =
        around &&
        kindIn(around, [
          "member_expression",
          "subscript_expression",
          "call_expression",
          "non_null_expression",
          "as_expression",
        ]);
      insert(call.range().start.index, wrap ? "(await " : "await ");
      if (wrap) insert(call.range().end.index, ")");
    }
    stack.add(fn.id());
    makeAsync(call, root, functions, insert, stack);
    stack.delete(fn.id());
  }
}

/** The helper test files render under: Next.js's router contexts, as a TanStack Router at the same URL. */

/** Pinned target versions. */
const QUERY_VERSION = "5.108.7";
const VERSIONS = {
  dependencies: {
    [START_MODULES.start]: "1.170.0",
    [ROUTER_PACKAGE]: "1.170.46",
    "@tanstack/react-router-ssr-query": "1.167.3",
    "@tanstack/react-query": QUERY_VERSION,
    isbot: "5.2.6",
    react: "19.2.7",
    "react-dom": "19.2.7",
    "@vercel/og": "1.0.1",
  },
  devDependencies: {
    vite: "8.4.1",
    "@vitejs/plugin-rsc": "0.5.41",
    "@vitejs/plugin-react": "6.3.0",
    nitro: "3.0.261103-rc",
    "@tanstack/router-cli": "1.168.1",
  },
  /** Only when the app already lists them: React 19's types. */
  reactTypes: { "@types/react": "^19.2.0", "@types/react-dom": "^19.2.0" },
  /** Only when the app already lists it: tsconfig's "bundler" module resolution needs TypeScript 5. */
  typescript: { typescript: "^5.9.3" },
  reactCompiler: {
    "babel-plugin-react-compiler": "1.0.0",
    "@rolldown/plugin-babel": "0.3.2",
    "@babel/core": "7.29.16",
  },
  svgr: { "vite-plugin-svgr": "5.2.0" },
  mdx: { "@mdx-js/rollup": "^3.1.1" },
  webVitals: { "web-vitals": "^6.2.3" },
  /** The pages API adapter's Node request and response: the srvx Nitro 3.0.261103-rc runs on. */
  pagesApi: { srvx: "1.0.8" },
  /** Only when the app has TypeScript but not Node's types, which the pages API adapter needs. */
  nodeTypes: { "@types/node": "^22.0.0" },
  lingui: {
    "@lingui/vite-plugin": "5.9.5",
    "@lingui/babel-plugin-lingui-macro": "5.9.5",
    "@rolldown/plugin-babel": "0.3.2",
    "@babel/core": "7.29.16",
  },
} as const;

/** What to use in place of common next.config plugins, which the migration drops. */
const PLUGIN_NOTES: Record<string, string> = {
  withContentlayer:
    "it ran Contentlayer inside next build; run `NODE_ENV=production contentlayer build` before `vite build` (otherwise MDX compiles for React's dev runtime, which server components can't run)",
  withBundleAnalyzer:
    "Next.js's bundle analyzer; rollup-plugin-visualizer does the same for Vite",
  withSentryConfig:
    "Sentry's Next.js build plugin; @sentry/vite-plugin uploads source maps for Vite",
  withMDX: "@next/mdx compiled .mdx pages; @mdx-js/rollup does it for Vite",
  withPWA:
    "next-pwa generated the service worker; vite-plugin-pwa does it for Vite",
  withAxiom: "Axiom's Next.js plugin; its rewrites need routes of their own",
};

/** next.config options that only Next.js reads; they are dropped, with why. */
const DROPPED: Record<string, string> = {
  output: "nitro builds the server (.output/)",
  turbopack:
    "Vite resolves modules; browser stubs for Node built-ins are Vite's default",
  webpack: "Vite builds the app",
  images: "next/image becomes a plain <img>; there is no image optimizer",
  experimental: "Next.js experiments",
  typescript: "type checking runs as its own script",
  eslint: "lint runs as its own script",
  agentRules: "Next.js dev scaffolding",
  typedRoutes:
    "TanStack Router types links and navigation from the route tree already (the links the migration made native; string hrefs on the stand-ins aren't checked)",
  poweredByHeader: "TanStack Start sends no x-powered-by header",
  productionBrowserSourceMaps: "Vite's build.sourcemap defaults to off",
  compress: "the host compresses responses",
  generateEtags: "Next.js only",
  devIndicators: "Next.js only",
  logging: "Next.js only",
  cacheComponents: "Next.js caching",
  cacheLife: "Next.js caching",
  staticPageGenerationTimeout: "Next.js only",
};

const STATIC_EXPORT_GAP = 'static export (output: "export") is not converted; the migration writes a Nitro server instead. Configure Start prerendering and verify its output before deploying to a static host';

/** Options src/server.ts and vite.config.ts read from app.config at runtime and build time. */
/**
 * next.config plugins kept around the exported config, by the package they come from: what they add
 * is read from app.config. next-intl's adds the `next-intl/config` alias to the app's request config.
 */
const KEPT_PLUGINS = new Set(["next-intl/plugin"]);

const KEPT = new Set([
  "headers",
  "redirects",
  "rewrites",
  "basePath",
  "trailingSlash",
  "skipTrailingSlashRedirect",
  "env",
  "transpilePackages",
  "serverExternalPackages",
  "allowedDevOrigins",
  "reactCompiler",
  "reactStrictMode",
  "outputFileTracingIncludes",
  "outputFileTracingExcludes",
  "outputFileTracingRoot",
]);

/** The app's own list of other origins that may call its server functions, which the migration writes once. */
const ALLOWED_ORIGINS_MODULE = "allowed-origins";

/**
 * next.config's serverActions.allowedOrigins is never carried over: the list lives in its own module
 * (src/start/allowed-origins.ts), which the migration writes empty and nothing of next.config reaches. When
 * next.config, or a local file it imports (followed through further local imports, once each), mentions
 * allowedOrigins at all (deliberately over-broad), the run flags it, with the list as a suggestion when it's a
 * plain array of string literals. A local import it can't read or parse is named; nothing here throws.
 */
function allowedOriginsFlag(
  root: SgNode,
  file: string,
  read: (path: string) => string | null,
  computed: { file: string; line: number; why: string }[] = [],
): { line: number; why: string } | null {
  const readable = (path: string) => {
    try {
      return read(path);
    } catch {
      return null;
    }
  };
  const unchecked: string[] = [];
  const visited = new Set([file]);
  const queue: { file: string; text: string; root: SgNode | null }[] = [{ file, text: root.text(), root }];
  let mentioned = false;
  while (queue.length) {
    const current = queue.shift()!;
    if (/allowedOrigins/.test(current.text)) mentioned = true;
    if (!current.root) continue;
    // A require(), require.resolve() or import() whose target isn't a literal: it can't be followed or carried.
    for (const call of current.root.findAll({ rule: { kind: "call_expression" } })) {
      const callee = call.field("function")?.text() ?? "";
      if (!/^(?:require|require\.resolve|import)$/.test(callee)) continue;
      const first = call.field("arguments")?.children().find((child) => child.isNamed() && child.kind() !== "comment");
      const literal = first?.kind() === "string" || (first?.kind() === "template_string" && !first.find({ rule: { kind: "template_substitution" } }));
      if (first && !literal)
        computed.push({
          file: current.file,
          line: call.range().start.line + 1,
          why: `${callee}(${first.text().slice(0, 60)}) has a computed target the migration can't trace, so what it loads isn't checked or carried: if app.config.ts needs it, make it a literal path or check it by hand`,
        });
    }
    // import and export statements, and literal require("…"), require.resolve("…") and import("…") calls.
    const specifiers = current.root.findAll({ rule: { kind: "string" } }).filter((node) => {
      const parent = node.parent();
      if (parent?.kind() === "import_statement" || parent?.kind() === "export_statement") return true;
      const call = parent?.kind() === "arguments" ? parent.parent() : null;
      return call?.kind() === "call_expression" && /^(?:require|require\.resolve|import)$/.test(call.field("function")?.text() ?? "");
    });
    for (const source of specifiers) {
      const spec = source.text().slice(1, -1);
      if (!spec.startsWith("./") && !spec.startsWith("../")) continue;
      const parts: string[] = [];
      for (const part of `${current.file.slice(0, current.file.lastIndexOf("/") + 1)}${spec}`.split("/")) {
        if (part === "..") parts.pop();
        else if (part !== ".") parts.push(part);
      }
      const base = parts.join("/");
      const extensions = [".ts", ".mts", ".cts", ".tsx", ".js", ".mjs", ".cjs", ".jsx", ".json"];
      const candidates = [base, ...extensions.map((ext) => base + ext), ...extensions.map((ext) => `${base}/index${ext}`)];
      const found = candidates.map((path) => [path, readable(path)] as const).find(([, text]) => typeof text === "string");
      if (!found) {
        unchecked.push(spec);
        continue;
      }
      const [path, text] = found as readonly [string, string];
      if (visited.has(path)) continue;
      visited.add(path);
      let parsed: SgNode | null = null;
      if (path.endsWith(".json")) {
        try {
          JSON.parse(text);
        } catch {
          unchecked.push(spec);
        }
      } else {
        try {
          parsed = parse({ path, text }).root();
          if (hasSyntaxError(parsed)) {
            unchecked.push(spec);
            parsed = null;
          }
        } catch {
          unchecked.push(spec);
        }
      }
      queue.push({ file: path, text, root: parsed });
    }
  }
  if (!mentioned && !unchecked.length) return null;
  const literal = root
    .findAll({ rule: { kind: "pair", has: { field: "key", regex: "^[\"'`]?allowedOrigins[\"'`]?$" } } })
    .map((pair) => pair.field("value"))
    .find((list) => list?.kind() === "array" && list.children().filter((c) => c.isNamed() && c.kind() !== "comment").every((c) => c.kind() === "string"));
  const at = root.find({ rule: { regex: "allowedOrigins" } });
  const where = `${STAND_INS_DIR}/${ALLOWED_ORIGINS_MODULE}.ts`;
  const couldnt = unchecked.length ? `couldn't check ${[...new Set(unchecked)].map((spec) => `"${spec}"`).join(", ")} for allowedOrigins` : "";
  return {
    line: (at ?? root).range().start.line + 1,
    why: mentioned
      ? `this app set serverActions.allowedOrigins in next.config; cross-origin server-function calls are refused until you add those origins to ${where}${literal ? ` (next.config lists ${literal.text().replace(/\s+/g, " ")})` : ""}${couldnt ? `; ${couldnt}` : ""}`
      : `${couldnt}: if they set serverActions.allowedOrigins, cross-origin server-function calls are refused until you add those origins to ${where}`,
  };
}

/** Whether the parser had to recover: an ERROR node, or a token it took as missing (a zero-width leaf). */
function hasSyntaxError(root: SgNode): boolean {
  if (root.find({ rule: { kind: "ERROR" } })) return true;
  const stack = [root];
  while (stack.length) {
    const node = stack.pop()!;
    const children = node.children();
    if (!children.length && node.text() === "" && node.kind() !== "program") return true;
    stack.push(...children);
  }
  return false;
}

/**
 * The packages app.config's literal require("…") calls name that have no CommonJS entry: `"type": "module"` (or
 * only .mjs targets) and no `require` condition or .cjs target in `exports`. Found from the app's node_modules or
 * a parent's (a workspace). require() of one fails when app.config loads.
 */
function esmOnlyRequires(appConfig: string, appDir: string): string[] {
  const names = [...appConfig.matchAll(/\brequire\(\s*["']([^"'./][^"']*)["']\s*\)/g)]
    .map(([, spec]) => (spec!.startsWith("@") ? spec!.split("/").slice(0, 2) : spec!.split("/").slice(0, 1)).join("/"))
    .filter((name) => !name.startsWith("node:"));
  const out: string[] = [];
  for (const name of [...new Set(names)]) {
    let manifest = null as { type?: string; main?: string; exports?: unknown } | null;
    for (let dir = appDir; ; dir = dir.split("/").slice(0, -1).join("/")) {
      const path = `${dir ? `${dir}/` : ""}node_modules/${name}/package.json`;
      try {
        if (files.exists(path)) {
          manifest = JSON.parse(files.read(path)) as typeof manifest;
          break;
        }
      } catch {
        break;
      }
      if (!dir) break;
    }
    if (!manifest) continue;
    const exportsText = JSON.stringify(manifest.exports ?? null);
    const commonJs = /"require"\s*:/.test(exportsText) || /\.cjs"/.test(exportsText) || /\.cjs$/.test(manifest.main ?? "");
    const esm = manifest.type === "module" || (manifest.exports !== undefined && !/\.c?js"/.test(exportsText.replace(/\.cjs"/g, "")) && /\.mjs"/.test(exportsText));
    if (esm && !commonJs) out.push(name);
  }
  return out;
}

/** A key as the object has it: an identifier, or a string literal's value; null for a computed key. */
function decodedKey(pair: SgNode): string | null {
  const key = pair.field("key");
  if (!key) return null;
  const unescape = (text: string) => text.replace(/\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})|\\(.)/g, (_all, braced, four, two, other) =>
    braced || four || two ? String.fromCodePoint(parseInt(braced || four || two, 16)) : other);
  if (key.kind() === "property_identifier") return unescape(key.text());
  if (key.kind() === "string") return unescape(key.text().slice(1, -1));
  if (key.kind() === "number") return String(Number(key.text()));
  return null;
}

interface ConfigFacts {
  /** Keys app.config keeps though the migration drops them elsewhere, because next.config's code uses them. */
  keptForUse?: string[];
  /** A next.config the model couldn't read: flagged with the keys it shows. */
  unreadConfig?: { file: string; line: number; why: string };
  unreadAllowedOrigins?: { file: string; line: number; why: string };
  /** require()/import() calls with computed targets in next.config or the local files it loads. */
  computedTargets?: { file: string; line: number; why: string }[];
  /** CommonJS-only features the config uses through free names (module.require, require.main). */
  commonJsOnly?: { name: string; line: number }[];
  /** Packages app.config require()s that have only an ES module entry. */
  esmOnlyRequires?: string[];
  /** next.config mentions serverActions.allowedOrigins, which isn't carried over (allowedOriginsFlag). */
  unreadableServerActions?: { line: number; why: string };
  runtimeFiles?: boolean;
  /** next.config exported a function of the phase: vite.config.ts records the phase before importing app.config.ts. */
  configFunction?: boolean;
  /** Line of an output option that requests or may request a static export. */
  staticExportLine?: number;
  lingui: boolean;
  /**
   * The @tailwindcss/postcss range the app's PostCSS config runs, or null. Its Vite plugin compiles the
   * CSS before Vite inlines @imports, so `@plugin` in a shared package's stylesheet resolves from there.
   */
  tailwind?: string | null;
  reactCompiler: boolean;
  /** next.config runs @svgr/webpack: an `.svg` import is a React component. */
  svgr?: boolean;
  /** The app imports next/web-vitals: its stand-in needs the web-vitals package. */
  webVitals?: boolean;
  /** next.config wraps itself with @next/mdx: .mdx modules compile with @mdx-js/rollup. */
  mdx?: MdxFacts | null;
  /** Pages API routes became server routes: src/start/pages-api.ts imports srvx and Node's types. */
  pagesApi?: boolean;
  /** Keep the app's request proxy in front of public and generated assets. */
  proxyAssets?: boolean;
  /** The app writes JSX in .js files, which Next.js compiles and Vite doesn't. */
  jsxInJs?: boolean;
  workflow: boolean;
  dropped: { key: string; why: string }[];
  unknown: string[];
}

interface TextEdit {
  start: number;
  end: number;
  text: string;
}

function applyText(text: string, edits: TextEdit[]): string {
  let out = text;
  for (const edit of [...edits].sort((a, b) => b.start - a.start))
    out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  return out;
}

/** A node's range as indexes into its file's text: jssg counts UTF-8 bytes, JavaScript strings count UTF-16 units. */
function range(node: SgNode): { start: number; end: number } {
  const text = node.getRoot().root().text();
  return {
    start: stringIndex(text, node.range().start.index),
    end: stringIndex(text, node.range().end.index),
  };
}

function stringIndex(text: string, byteIndex: number): number {
  if (!/[^\x00-\x7f]/.test(text)) return byteIndex;
  let bytes = 0;
  let i = 0;
  while (i < text.length && bytes < byteIndex) {
    const code = text.codePointAt(i)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    i += code >= 0x10000 ? 2 : 1;
  }
  return i;
}

function keyOf(pair: SgNode): string {
  const key =
    pair.kind() === "shorthand_property_identifier"
      ? pair
      : (pair.field("key") ?? pair.field("name"));
  return propertyName(key) ?? key?.text() ?? "";
}

function isModuleExports(node: SgNode | null): boolean {
  return identifierName(node?.field("object")) === "module" && accessedProperty(node) === "exports";
}

/** Unknown, including an env/identifier value, could request export. */
function couldExport(value: SgNode | null): boolean {
  const literal = stringValue(value);
  if (literal !== null) return literal === "export";
  if (value?.text() === "undefined") return false;
  if (value?.kind() === "ternary_expression") return couldExport(value.field("consequence")) || couldExport(value.field("alternative"));
  if (value && ["as_expression", "satisfies_expression", "parenthesized_expression"].includes(String(value.kind())))
    return couldExport(value.children().find(node => node.isNamed() && node.kind() !== "comment") ?? null);
  return true;
}

interface MigratedConfig {
  appConfig: string;
  hasBuildWrapper: boolean;
  /** Top-level statements that only make sense at build time (they read import.meta.url), with the imports they use. */
  buildStatements: string[];
  buildImports: string[];
  facts: ConfigFacts;
}

/**
 * next.config's text, given the config object (from the Next.js model's configOf), as app.config.ts:
 * Next-only options dropped, wrappers unwrapped, build-time statements moved out.
 */
/** next.config's @next/mdx, as @mdx-js/rollup takes it (vite.config.ts), or why it couldn't be read. */
interface MdxFacts {
  /** The name next.config bound createMDX()'s result to (`withMDX`), which the migration unwraps. */
  wrapper: string | null;
  line: number;
  /** `@mdx-js/rollup`'s options as code, with plugin names imported; null when they couldn't be read. */
  options: string | null;
  /** Import statements the options need: the plugins named by string, and next.config's own imports they use. */
  imports: string[];
  /** next.config's `extension` (a regex), which becomes `include`; null for @next/mdx's default, `.mdx`. */
  extension: string | null;
  /** next.config's own declarations the options or extension use (and what those use), in source order. */
  prelude?: string[];
  /** Why the options weren't converted. */
  why?: string;
  /** `mdx-components.tsx` (Next.js's providerImportSource), relative to vite.config, when the app has one. */
  provider?: string | null;
}

/** An identifier for the default import of a plugin package: "remark-gfm" -> mdxRemarkGfm. */
function mdxPluginName(pkg: string): string {
  const words = pkg.replace(/^@/, "").split(/[^A-Za-z0-9]+/).filter(Boolean);
  return `mdx${words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join("")}`;
}

/**
 * Reads `createMDX({ extension, options: { remarkPlugins, rehypePlugins, ... } })` from `@next/mdx`. Plugins
 * written as package names (strings, as Turbopack needs) become default imports; plugins and option values
 * that are expressions are kept as written, with the imports from next.config they use. Anything that isn't
 * an object or array literal there (a variable, a spread, a call that builds the plugin list) isn't read.
 */
function readMdx(root: SgNode): MdxFacts | null {
  const statement = root.findAll({ rule: { kind: "import_statement" } }).find((s) => s.field("source")?.text().slice(1, -1) === "@next/mdx");
  const local = statement?.children().find((c) => c.kind() === "import_clause")?.children().find((c) => c.kind() === "identifier")?.text();
  if (!statement || !local) {
    // A CommonJS next.config requires it: not read (its options run in next.config's own scope), but flagged.
    const required = root.findAll({ rule: { pattern: 'require("@next/mdx")' } })[0] ?? root.findAll({ rule: { pattern: "require('@next/mdx')" } })[0];
    if (!required) return null;
    let declarator: SgNode | null = required;
    while (declarator && declarator.kind() !== "variable_declarator") declarator = declarator.parent();
    return {
      wrapper: declarator?.field("name")?.text() ?? null,
      line: required.range().start.line + 1,
      options: null,
      imports: [],
      extension: null,
      why: "next.config requires @next/mdx (CommonJS); only `import createMDX from \"@next/mdx\"` with options vite.config.ts can evaluate is converted",
    };
  }
  const call = root.findAll({ rule: { kind: "call_expression" } }).find((c) => c.field("function")?.text() === local);
  if (!call) return null;
  const declarator = call.parent()?.kind() === "variable_declarator" ? call.parent() : null;
  const facts: MdxFacts = {
    wrapper: declarator?.field("name")?.text() ?? null,
    line: call.range().start.line + 1,
    options: null,
    imports: [],
    extension: null,
  };
  const unread = (why: string, node: SgNode = call) => ({ ...facts, line: node.range().start.line + 1, why });
  const args = call.field("arguments")?.children().filter((c) => c.isNamed()) ?? [];
  if (args.length > 1 || (args[0] && args[0].kind() !== "object")) return unread("createMDX() isn't called with an object literal");
  const pairsOf = (object: SgNode) => object.children().filter((c) => c.isNamed());
  let optionsNode: SgNode | null = null;
  let extensionNode: SgNode | null = null;
  for (const member of args[0] ? pairsOf(args[0]) : []) {
    if (member.kind() !== "pair") return unread("createMDX()'s object has a spread or a method", member);
    if (keyOf(member) === "extension") {
      extensionNode = member.field("value");
      facts.extension = extensionNode?.text() ?? null;
    }
    else if (keyOf(member) === "options") optionsNode = member.field("value");
  }
  const generated = new Map<string, string>();
  const converted: string[] = [];
  if (optionsNode) {
    if (optionsNode.kind() !== "object") return unread("@next/mdx's options aren't an object literal", optionsNode);
    for (const member of pairsOf(optionsNode)) {
      if (member.kind() !== "pair") return unread("@next/mdx's options have a spread or a shorthand", member);
      const key = keyOf(member);
      const value = member.field("value")!;
      if (key !== "remarkPlugins" && key !== "rehypePlugins") {
        converted.push(member.text());
        continue;
      }
      if (value.kind() !== "array") return unread(`${key} isn't an array literal`, value);
      const plugins: string[] = [];
      for (const entry of value.children().filter((c) => c.isNamed())) {
        const pluginOf = (node: SgNode) => {
          if (node.kind() !== "string") return node.kind() === "identifier" || node.kind() === "member_expression" ? node.text() : null;
          const pkg = node.text().slice(1, -1);
          if (!generated.has(pkg)) generated.set(pkg, mdxPluginName(pkg));
          return generated.get(pkg)!;
        };
        if (entry.kind() === "array") {
          const [plugin, ...options] = entry.children().filter((c) => c.isNamed());
          const name = plugin ? pluginOf(plugin) : null;
          if (!name) return unread(`a ${key} entry isn't a plugin name, a plugin or [plugin, options]`, entry);
          plugins.push(`[${[name, ...options.map((o) => o.text())].join(", ")}]`);
        } else {
          const name = pluginOf(entry);
          if (!name) return unread(`a ${key} entry isn't a plugin name, a plugin or [plugin, options]`, entry);
          plugins.push(name);
        }
      }
      converted.push(`${key}: [${plugins.join(", ")}]`);
    }
  }
  const options = `{ ${converted.join(", ")} }`;
  // The names the options and extension use. next.config's own top-level declarations come along (with
  // the ones they use), and imports from next.config come with them.
  const declared = configDeclarations(root);
  const imported = new Set(
    root.findAll({ rule: { kind: "import_statement" } }).flatMap((statement) =>
      (statement.children().find((c) => c.kind() === "import_clause")?.findAll({ rule: { kind: "identifier" } }) ?? []).map((id) => id.text()),
    ),
  );
  // Statements by their offset: ast-grep hands out a new node object on each access.
  const at = (node: SgNode) => node.range().start.index;
  const callStatement = root.children().find((statement) => statement.range().start.index <= call.range().start.index && statement.range().end.index >= call.range().end.index);
  const callAt = callStatement ? at(callStatement) : -1;
  const carried = new Map<number, SgNode>();
  const used = new Set<string>();
  const queue = [optionsNode, extensionNode].flatMap((node) => (node ? freeNames(node) : []));
  while (queue.length) {
    const name = queue.shift()!;
    if (used.has(name)) continue;
    used.add(name);
    const statement = declared.get(name);
    if (!statement) {
      if (imported.has(name) || CONFIG_GLOBALS.has(name)) continue;
      return unread(`the options use ${name}, which isn't an import or a top-level declaration of next.config (a parameter of its function, say), so vite.config.ts can't evaluate it the same way`, optionsNode ?? call);
    }
    if (at(statement) === callAt)
      return unread(`the options use ${name}, which is declared with createMDX()'s own call`, statement);
    if (/\b(require|__dirname|__filename|module\.exports|exports)\b/.test(statement.text()))
      return unread(`the options use ${name}, whose declaration uses CommonJS (require, __dirname), which vite.config.ts can't run`, statement);
    if (statement.kind() === "export_statement" && /^export\s+default\b/.test(statement.text()))
      return unread(`the options use ${name}, next.config's default export`, statement);
    if (!carried.has(at(statement))) {
      carried.set(at(statement), statement);
      queue.push(...freeNames(statement));
    }
  }
  // Their value must be what createMDX() saw: no other statement of next.config may touch them.
  for (const name of used) {
    if (!declared.has(name) && !imported.has(name)) continue;
    for (const statement of root.children()) {
      if (at(statement) === callAt || carried.has(at(statement)) || statement.kind() === "import_statement") continue;
      if (referencedNames(statement).includes(name))
        return unread(`the options use ${name}, which another statement of next.config also uses (it could change it before createMDX() runs)`, statement);
    }
  }
  if ([optionsNode, extensionNode, ...carried.values()].some((node) => node && /\bprocess\.env\b/.test(node.text())))
    return unread("the options read process.env, which vite.config.ts evaluates at another point than next.config", optionsNode ?? call);
  const prelude = [...carried.values()]
    .sort((a, b) => a.range().start.index - b.range().start.index)
    .map((statement) => statement.text().replace(/^export\s+/, ""));
  facts.options = options;
  facts.prelude = prelude;
  facts.imports = [
    ...[...generated].map(([pkg, name]) => `import ${name} from ${JSON.stringify(pkg)};`),
    ...importsUsedBy(root, [options, facts.extension ?? "", ...prelude].join("\n")).filter((s) => !/@next\/mdx/.test(s)),
  ];
  return facts;
}

/**
 * Whether vite.config.ts compiles `file` with @mdx-js/rollup: next.config's @next/mdx options converted,
 * and its `extension` (default `.mdx`) is a regex literal that matches.
 */
function mdxCompiles(app: NextApp, file: string): boolean {
  if (!app.configFile || !/\.mdx?$/.test(file)) return false;
  let text: string;
  try {
    text = files.read(app.configFile);
  } catch {
    return false;
  }
  const mdx = readMdx(parse({ text, path: app.configFile }).root());
  if (!mdx?.options) return false;
  if (!mdx.extension) return file.endsWith(".mdx");
  const literal = mdx.extension.match(/^\/(.+)\/([a-z]*)$/s);
  // Not a regex literal: which files it matches isn't known here, so the route keeps its flag.
  if (!literal) return false;
  try {
    return new RegExp(literal[1]!, literal[2]).test(file);
  } catch {
    return false;
  }
}

/** Globals next.config's MDX options may read: vite.config.ts has the same ones. */
const CONFIG_GLOBALS = new Set([
  "undefined", "NaN", "Infinity", "globalThis", "Object", "Array", "String", "Number", "Boolean", "Symbol", "BigInt", "Math", "JSON",
  "Date", "RegExp", "Error", "TypeError", "Map", "Set", "WeakMap", "WeakSet", "Promise", "URL", "URLSearchParams", "console",
  "structuredClone", "encodeURIComponent", "decodeURIComponent", "encodeURI", "decodeURI", "parseInt", "parseFloat", "isNaN", "isFinite", "process",
]);

/** The names `node` reads that it doesn't declare itself (its functions' parameters and locals). */
function freeNames(node: SgNode): string[] {
  const local = new Set<string>();
  for (const binding of node.findAll({
    rule: {
      any: [
        { kind: "identifier", inside: { kind: "formal_parameters", stopBy: "end" } },
        { kind: "identifier", inside: { kind: "variable_declarator", field: "name", stopBy: "end" } },
        { kind: "identifier", inside: { kind: "arrow_function", field: "parameter" } },
        { kind: "identifier", inside: { kind: "catch_clause", field: "parameter", stopBy: "end" } },
        { kind: "shorthand_property_identifier_pattern" },
      ],
    },
  }))
    local.add(binding.text());
  for (const fn of node.findAll({ rule: { any: [{ kind: "function_declaration" }, { kind: "function_expression" }, { kind: "class_declaration" }] } })) {
    const name = fn.field("name")?.text();
    if (name && fn !== node) local.add(name);
  }
  return referencedNames(node).filter((name) => !local.has(name));
}

/** The names a node reads: identifiers and shorthand properties (not property names or keys). */
function referencedNames(node: SgNode): string[] {
  return node.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier" }] } }).map((n) => n.text());
}

/** next.config's top-level `const`/`let`/`var`, function and class declarations, by the names they bind. */
function configDeclarations(root: SgNode): Map<string, SgNode> {
  const out = new Map<string, SgNode>();
  for (const statement of root.children()) {
    const declaration = statement.kind() === "export_statement" ? statement.field("declaration") : statement;
    if (!declaration) continue;
    const kind = String(declaration.kind());
    if (kind === "lexical_declaration" || kind === "variable_declaration") {
      for (const declarator of declaration.children().filter((c) => c.kind() === "variable_declarator")) {
        const name = declarator.field("name");
        if (!name) continue;
        const bound = name.kind() === "identifier" ? [name] : name.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier_pattern" }] } });
        for (const id of bound) out.set(id.text(), statement);
      }
    } else if (/^(function_declaration|generator_function_declaration|class_declaration)$/.test(kind)) {
      const name = declaration.field("name")?.text();
      if (name) out.set(name, statement);
    }
  }
  return out;
}

/** vite.config's @mdx-js/rollup plugin for next.config's @next/mdx, or a commented stub saying why not. */
function mdxPlugin(mdx: FromStep<MdxFacts>): string {
  const provider = mdx.provider ? `, providerImportSource: fileURLToPath(new URL(${JSON.stringify(`./${mdx.provider}`)}, import.meta.url))` : "";
  const include = `include: ${mdx.extension ?? "/\\.mdx$/"}`;
  if (mdx.options && mdx.prelude?.length)
    return `// next.config's @next/mdx: .mdx modules compile with the same options (and the declarations they use, from
    // next.config); mdx-components is the provider, as in Next.js.
    {
      enforce: "pre",
      ...mdx((() => {
        ${mdx.prelude.join("\n").replace(/\n/g, "\n        ")}
        return { ...${mdx.options}, ${include}${provider} };
      })()),
    }`;
  if (mdx.options)
    return `// next.config's @next/mdx: .mdx modules compile with the same options; mdx-components is the provider, as in Next.js.
    { enforce: "pre", ...mdx({ ...${mdx.options}, ${include}${provider} }) }`;
  return `// next.config's @next/mdx options weren't converted (${mdx.why}). Add @mdx-js/rollup with them:
    // { enforce: "pre", ...mdx({ remarkPlugins: [/* ... */], rehypePlugins: [/* ... */], ${include}${provider ? `, providerImportSource: "./${mdx.provider}"` : ""} }) },`;
}

function migrateNextConfig(
  root: SgNode,
  configObject: SgNode,
  members: readonly { start: number; end: number }[],
  wrappers: string[],
  supportImport: string,
  keepBuildWrappers = true,
  relocate?: { from: string; to: string },
): MigratedConfig {
  const text = root.text();
  const edits: TextEdit[] = [];
  const constantsImport = supportImport.replace(/\/request$/, "/constants");
  const facts: ConfigFacts = {
    lingui: false,
    reactCompiler: false,
    workflow: wrappers.includes("withWorkflow"),
    dropped: [],
    unknown: [],
    mdx: readMdx(root),
  };

  const membersByOffset = new Map(root.findAll({
    rule: { any: ["pair", "method_definition", "shorthand_property_identifier"].map(kind => ({ kind })) },
  }).map(node => [node.range().start.index, node]));
  const pairs = new Map<string, SgNode>();
  for (const { start, end } of members) {
    const node = membersByOffset.get(start);
    if (node?.range().end.index === end) pairs.set(keyOf(node), node);
  }
  const kept: string[] = [];
  for (const [key, pair] of pairs) {
    if (key.startsWith("outputFileTracing")) facts.runtimeFiles = true;
    if (key === "output" && couldExport(pair.field("value"))) {
      facts.staticExportLine = pair.range().start.line + 1;
      facts.dropped.push({ key, why: STATIC_EXPORT_GAP });
      continue;
    }
    if (key === "reactCompiler") facts.reactCompiler = true;
    if (key === "experimental" && /@lingui\/swc-plugin/.test(pair.text()))
      facts.lingui = true;
    if (key === "turbopack" && /@lingui\/loader/.test(pair.text()))
      facts.lingui = true;
    if (
      (key === "turbopack" || key === "webpack") &&
      /@svgr\/webpack/.test(pair.text())
    )
      facts.svgr = true;
    if (KEPT.has(key)) kept.push(pair.text());
    else if (DROPPED[key]) facts.dropped.push({ key, why: DROPPED[key] });
    else facts.unknown.push(key);
  }
  // Code after the object that reads or writes a key the object loses (`nextConfig.experimental.x = 1`) would
  // fail in app.config: such a key is kept whole, with what it holds. A use of the object other than through a
  // property (passed to a function, say) could read any key: then every key is kept, and that's flagged.
  const keptKeys = new Set([...pairs.keys()].filter((key) => KEPT.has(key)));
  const keepWhole = (key: string) => {
    const pair = pairs.get(key);
    if (!pair || keptKeys.has(key)) return;
    keptKeys.add(key);
    kept.push(pair.text());
    facts.dropped = facts.dropped.filter((entry) => entry.key !== key);
    facts.unknown = facts.unknown.filter((entry) => entry !== key);
    facts.keptForUse = [...(facts.keptForUse ?? []), key];
  };
  let holder = configObject.parent();
  while (holder && ["satisfies_expression", "as_expression", "parenthesized_expression"].includes(holder.kind())) holder = holder.parent();
  const binding = holder?.kind() === "variable_declarator" ? identifierName(holder.field("name")) : null;
  if (binding) {
    const inside = (node: SgNode, outer: SgNode) => node.range().start.index >= outer.range().start.index && node.range().end.index <= outer.range().end.index;
    const same = (a: SgNode | null | undefined, b: SgNode | null | undefined) => !!a && !!b && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index && a.kind() === b.kind();
    /** The object handed on as the config: exported, assigned to module.exports, returned, or passed to a wrapper there. */
    const handedOn = (use: SgNode) => {
      let node = use;
      while (node.parent() && ["arguments", "call_expression", "parenthesized_expression", "satisfies_expression", "as_expression", "await_expression"].includes(node.parent()!.kind())) node = node.parent()!;
      const parent = node.parent();
      if (!parent) return false;
      if (parent.kind() === "return_statement" || parent.kind() === "export_statement") return true;
      if (parent.kind() === "arrow_function" && same(parent.field("body"), node)) return true;
      const left = parent.field("left");
      const target = accessedProperty(left) === "default" ? left?.field("object") ?? null : left;
      return parent.kind() === "assignment_expression" && same(parent.field("right"), node) &&
        (isModuleExports(target) || identifierName(target) === "exports");
    };
    /** The property names a use reads through, `nextConfig.experimental.serverActions.x` giving experimental, serverActions, x. */
    const pathOf = (use: SgNode) => {
      const path: string[] = [];
      let node = use;
      for (let parent = node.parent(); parent && same(parent.field("object"), node); node = parent, parent = node.parent()) {
        const key = accessedProperty(parent);
        if (key === null) break;
        path.push(key);
      }
      return { path, outermost: node };
    };
    for (const use of root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier" }] } })) {
      if (identifierName(use) !== binding) continue;
      if (holder && inside(use, holder)) continue;
      if (handedOn(use)) continue;
      const { path, outermost } = pathOf(use);
      if (!path.length) {
        for (const key of pairs.keys()) keepWhole(key);
        continue;
      }
      keepWhole(path[0]!);
    }
  }
  const objectEdit = {
    ...range(configObject),
    text: kept.length ? `{\n  ${kept.join(",\n  ")},\n}` : "{}",
  };
  edits.push(objectEdit);

  const keptNames = new Set(
    root
      .findAll({ rule: { kind: "import_statement" } })
      .filter((statement) =>
        KEPT_PLUGINS.has(statement.field("source")?.text().slice(1, -1) ?? ""),
      )
      .flatMap((statement) =>
        statement
          .findAll({
            rule: {
              kind: "identifier",
              inside: { kind: "import_clause", stopBy: "end" },
            },
          })
          .map((id) => id.text()),
      ),
  );
  for (const declarator of root.findAll({
    rule: {
      kind: "variable_declarator",
      has: { field: "value", kind: "call_expression" },
    },
  })) {
    if (
      keptNames.has(
        /^[\w$]+/.exec(declarator.field("value")!.text())?.[0] ?? "",
      )
    )
      keptNames.add(declarator.field("name")!.text());
  }
  const keptPlugins: string[] = [];
  const unwrap = (node: SgNode | null): SgNode | null => {
    for (let guard = 0; node && guard < 20; guard++) {
      if (
        node.kind() === "call_expression" &&
        wrappers.includes(node.field("function")!.text())
      ) {
        const callee = node.field("function")!.text();
        if (
          keepBuildWrappers && keptNames.has(/^[\w$]+/.exec(callee)?.[0] ?? "") &&
          !keptPlugins.includes(callee)
        )
          keptPlugins.push(callee);
        node =
          node
            .field("arguments")
            ?.children()
            .find((c) => c.isNamed()) ?? null;
      } else if (node.kind() === "ternary_expression") {
        const [a, b] = [
          unwrap(node.field("consequence")),
          unwrap(node.field("alternative")),
        ];
        return a && b && a.text() === b.text() ? a : node;
      } else if (node.kind() === "identifier") {
        const value = topLevelValue(root, node.text());
        if (
          !value ||
          value.kind() === "object" ||
          unwrap(value)?.text() === value.text()
        )
          return node;
        node = value;
      } else return node;
    }
    return node;
  };
  let exportsFunction = false;
  for (const child of root.children()) {
    let exported: SgNode | null = null;
    // The edit that writes the export in front of the value: `export default ` as it is, or for
    // module.exports, in its place. A config function becomes a const app.config.ts calls instead.
    let exportEdit: { start: number; end: number; text: string } | null = null;
    if (
      child.kind() === "export_statement" &&
      child.children().some((c) => c.kind() === "default")
    ) {
      exported = child.field("value") ?? child.field("declaration");
      if (exported) exportEdit = { start: range(child).start, end: range(exported).start, text: "" };
    } else {
      const assignment =
        child.kind() === "expression_statement" ? child.child(0) : null;
      if (
        assignment?.kind() !== "assignment_expression" ||
        !isModuleExports(assignment.field("left"))
      )
        continue;
      exported = assignment.field("right");
      const left = range(assignment.field("left")!);
      exportEdit = {
        start: left.start,
        end: range(exported!).start,
        text: "export default ",
      };
      edits.push(exportEdit);
    }
    const value = unwrap(exported);
    if (
      value &&
      CONFIG_FUNCTION_KINDS.includes(String(value.kind())) &&
      !keptPlugins.length &&
      exportEdit
    ) {
      exportsFunction = true;
      exportEdit.text = "const nextConfigFunction: NextConfigFunction = ";
      if (!edits.includes(exportEdit)) edits.push(exportEdit);
      // As an expression it needs its statement ended (a function declaration had none).
      if (!child.text().trimEnd().endsWith(";"))
        edits.push({ start: range(child).end, end: range(child).end, text: ";" });
    }
    if (value && exported && value.text() !== exported.text()) {
      const at = range(value);
      let inner = value.text();
      if (objectEdit.start >= at.start && objectEdit.end <= at.end) {
        inner =
          inner.slice(0, objectEdit.start - at.start) +
          objectEdit.text +
          inner.slice(objectEdit.end - at.start);
        edits.splice(edits.indexOf(objectEdit), 1);
      }
      edits.push({
        ...range(exported),
        text: keptPlugins.reduceRight(
          (wrapped, plugin) => `${plugin}(${wrapped})`,
          inner,
        ),
      });
    }
  }

  for (const wrapper of wrappers) {
    if (wrapper === "withWorkflow" || keptPlugins.includes(wrapper)) continue;
    const mdx = facts.mdx?.wrapper === wrapper ? facts.mdx : null;
    facts.dropped.push({
      key: wrapper,
      why: mdx?.options
        ? "@next/mdx: converted, @mdx-js/rollup compiles .mdx in vite.config.ts with the same options"
        : mdx
          ? `${PLUGIN_NOTES[wrapper] ?? "@next/mdx compiled .mdx"}; its options weren't converted (${mdx.why}): vite.config.ts has a commented stub`
          : PLUGIN_NOTES[wrapper] ??
            "a Next.js config plugin; whatever it added to the build (a build step, generated files, aliases) needs a Vite plugin or script",
    });
  }

  const buildStatements: string[] = [];
  for (const child of root.children()) {
    if (
      child.kind() === "expression_statement" &&
      /import\.meta\.url/.test(child.text())
    ) {
      const comment = child.prev();
      const withComment =
        comment?.kind() === "comment" &&
        comment.range().end.line === child.range().start.line - 1
          ? comment
          : null;
      buildStatements.push(
        withComment ? `${withComment.text()}\n${child.text()}` : child.text(),
      );
      edits.push({
        start: range(withComment ?? child).start,
        end: range(child).end,
        text: "",
      });
    }
  }

  for (const statement of root.findAll({
    rule: { kind: "import_statement" },
  })) {
    const sourceNode = statement.field("source");
    const source = stringValue(sourceNode);
    if (relocate && sourceNode && source && (source.startsWith("./") || source.startsWith("../"))) {
      const origin = relocate.from.split("/").slice(0, -1).join("/");
      const target = normalizePath(`${origin}/${source}`);
      edits.push({ ...range(sourceNode), text: JSON.stringify(relativePath(relocate.to, target)) });
    }
    if (source === "next")
      edits.push({
        ...range(statement),
        text: `import type { NextConfig } from ${JSON.stringify(supportImport)};`,
      });
    if (source === "next/constants") {
      edits.push({
        ...range(statement.field("source")!),
        text: JSON.stringify(constantsImport),
      });
      continue;
    }
    if (KEPT_PLUGINS.has(source ?? "")) continue;
    if (
      source?.startsWith("next/") ||
      wrappers.some((w) => statement.text().includes(w))
    ) {
      if (source !== "next") edits.push({ ...range(statement), text: "" });
    }
  }

  edits.push(...requiresAsImports(root, constantsImport, wrappers));

  let appConfig = applyText(text, edits);
  const buildImports = importsUsedBy(root, buildStatements.join("\n"));
  const droppedWrappers = wrappers.filter((name) =>
    /^[\w$]+$/.test(name) && !keptPlugins.includes(name),
  );
  appConfig = dropUnused(appConfig, droppedWrappers);
  // Semicolon-free CommonJS config can leave a removed plugin's declaration
  // behind, still evaluating its require() in Vite's ESM config loader.
  const migratedRoot = parse({ text: appConfig, path: "app.config.ts" }).root();
  const unusedWrappers = migratedRoot.children().filter((statement) => {
    if (!["lexical_declaration", "variable_declaration"].includes(String(statement.kind())))
      return false;
    const bindings = statement.children().filter((c) => c.kind() === "variable_declarator");
    const name = bindings.length === 1 ? bindings[0]!.field("name")?.text() : undefined;
    return !!name && droppedWrappers.includes(name) &&
      migratedRoot.findAll({ rule: { kind: "identifier", regex: `^${name.replace(/\$/g, "\\$")}$` } }).length === 1;
  });
  appConfig = dropUnused(migratedRoot.commitEdits(unusedWrappers.map((statement) => remove(statement))), droppedWrappers);
  if (!keepBuildWrappers) {
    // Count identifiers, not occurrences in strings: e.g. `intl` also appears
    // in the import source "next-intl/plugin".
    const runtime = parse({ text: appConfig, path: "app.runtime.config.ts" }).root();
    const identifiers = runtime.findAll({ rule: { kind: "identifier" } }).map(node => node.text());
    const unusedPlugins = runtime.findAll({ rule: { kind: "import_statement" } }).filter(statement => {
      const source = statement.field("source")?.text().slice(1, -1);
      const names = localNames(statement);
      return KEPT_PLUGINS.has(source ?? "") && names.length > 0 &&
        names.every(name => identifiers.filter(identifier => identifier === name).length <= 1);
    });
    appConfig = runtime.commitEdits(unusedPlugins.map(statement => remove(statement)));
  }
  if (exportsFunction) {
    // Next.js calls a config function with the phase it runs in; app.config.ts is the config itself.
    // Typed as Next.js calls it, so its parameters aren't implicit anys and a one-parameter
    // function takes the two arguments.
    facts.configFunction = true;
    appConfig = `import type { NextConfig as AppConfig } from ${JSON.stringify(supportImport)};\nimport { currentPhase } from ${JSON.stringify(constantsImport)};\n${appConfig}`;
    appConfig += `\n// next.config exported a function of the phase: Next.js calls it with PHASE_PRODUCTION_BUILD in \`next build\`,\n// PHASE_DEVELOPMENT_SERVER in \`next dev\` and PHASE_PRODUCTION_SERVER in \`next start\`. vite.config.ts records the phase\n// from Vite's command before it imports this module; the built server is the production server.\ntype NextConfigFunction = (phase: string, context: { defaultConfig: AppConfig }) => AppConfig | Promise<AppConfig>;\nexport default await nextConfigFunction(currentPhase(), { defaultConfig: {} });\n`;
  }
  const plugins = [
    ...appConfig.matchAll(
      /^import\s+(?!type\b)[^;]*?from\s*["']([^"'./][^"']*)["']/gm,
    ),
  ].some(([, source]) => !source!.startsWith("node:"));
  if (plugins)
    appConfig = `import ${JSON.stringify(supportImport.replace(/\/request$/, "/turbopack-env"))};\n${appConfig}`;
  const finalConfig = withoutCommonJsGlobals(appConfig);
  return {
    appConfig: finalConfig.replace(/\n{3,}/g, "\n\n"),
    hasBuildWrapper: keptPlugins.length > 0,
    buildStatements,
    buildImports,
    facts,
  };
}

/**
 * app.config.ts is an ES module, where CommonJS's `__dirname`, `__filename` and `require` aren't defined: a next.config.js
 * that used them (`outputFileTracingRoot: path.join(__dirname, "..")`) made every request of the built server
 * answer 500. They become `import.meta.dirname` and `import.meta.filename`, unless the config declares its own.
 * Vite loads app.config from the app's directory, so a value used when the app builds is the same; in the built
 * server's bundle they name the bundle's directory, where Next.js gave the app's.
 */
function withoutCommonJsGlobals(text: string): string {
  if (!/\b(?:__dirname|__filename|require)\b/.test(text)) return text;
  const root = parse({ path: "app.config.ts", text }).root();
  const declared = boundNames(root);
  const edits = root
    .findAll({ rule: { kind: "identifier", regex: "^__(?:dirname|filename)$" } })
    .filter((id) => !declared.has(id.text()))
    .map((id) => id.replace(id.text() === "__dirname" ? "import.meta.dirname" : "import.meta.filename"));
  // app.config runs only when the app builds (the built server gets its evaluated options), so __dirname is the
  // directory it's in, next.config's, as under `next build`.
  const out = edits.length ? root.commitEdits(edits) : text;
  // A reference to the module's free `require` (top level, inside the object, a function, a branch,
  // require.resolve): app.config gets a real one, so every such call behaves as it did in next.config: lazily,
  // conditionally, from app.config's directory. Decided per reference, as JavaScript resolves names: a `require`
  // bound in an inner scope (a parameter, a catch clause, a block's const) shadows only there; one bound at module
  // scope (its own function, its own createRequire, an import, a hoisted var) means the config has its own, and
  // nothing is added. The helper's name is one no identifier in the file has.
  if (!freeRequireReferences(root).length) return out;
  const taken = new Set(root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier" }, { kind: "type_identifier" }] } }).map((id) => id.text()));
  let helper = "__nextToStartCreateRequire";
  for (let n = 2; taken.has(helper); n++) helper = `__nextToStartCreateRequire${n}`;
  return `import { createRequire as ${helper} } from "node:module";\nconst require = ${helper}(import.meta.url);\n${out}`;
}

/** Scope-creating node kinds, for resolving a name as JavaScript does. */
const FUNCTION_SCOPES = ["function_declaration", "generator_function_declaration", "function_expression", "function", "generator_function", "arrow_function", "method_definition"];
const BLOCK_SCOPES = ["statement_block", "for_statement", "for_in_statement", "switch_body", "catch_clause", "class_body"];

/** Where a binding occurrence of an identifier puts its name: the scope node, or null when it isn't a binding. */
function bindingScope(id: SgNode): SgNode | null {
  const parent = id.parent();
  if (!parent) return null;
  const kind = String(parent.kind());
  const same = (node: SgNode | null | undefined) => !!node && node.range().start.index === id.range().start.index && node.kind() === id.kind();
  const enclosing = (kinds: string[], from: SgNode) => {
    for (let node = from.parent(); node; node = node.parent()) if (kinds.includes(String(node.kind())) || node.kind() === "program") return node;
    return null;
  };
  const isNode = (node: SgNode | null | undefined, other: SgNode) =>
    !!node && node.range().start.index === other.range().start.index && node.range().end.index === other.range().end.index && node.kind() === other.kind();
  // Climb out of destructuring patterns to the declaring construct. A default value on the way (`{ a = require }`,
  // `(r = require) => …`) is a reference, not a binding.
  let site: SgNode = id;
  let up: SgNode | null = parent;
  for (;;) {
    const upKind = String(up?.kind() ?? "");
    if (["assignment_pattern", "object_assignment_pattern"].includes(upKind) && isNode(up!.field("right"), site)) return null;
    if (["required_parameter", "optional_parameter"].includes(upKind) && isNode(up!.field("value"), site)) return null;
    if (!up || !["object_pattern", "array_pattern", "pair_pattern", "assignment_pattern", "rest_pattern", "shorthand_property_identifier_pattern", "object_assignment_pattern"].includes(upKind)) break;
    // A pair's key (`{ require: r }`) names a property, not a binding.
    if (upKind === "pair_pattern" && isNode(up.field("key"), site)) return null;
    site = up;
    up = up.parent();
  }
  const upKind = String(up?.kind() ?? "");
  // for (var require of …), for (const { require } in …): a declaration; for (require of …) assigns.
  if (upKind === "for_in_statement" && isNode(up!.field("left"), site)) {
    const declared = up!.field("kind")?.text();
    if (!declared) return null;
    if (declared !== "var") return up;
    const scope = enclosing(FUNCTION_SCOPES, up!);
    return scope?.kind() === "program" ? scope : (scope?.field("body") ?? scope);
  }
  if (upKind === "variable_declarator" && (same(up?.field("name")) || site !== id)) {
    const declaration = up?.parent();
    const isVar = declaration?.kind() === "variable_declaration";
    if (!isVar) return enclosing(BLOCK_SCOPES, declaration!);
    // A function's var lives in its body: a parameter's default value doesn't see it.
    const scope = enclosing(FUNCTION_SCOPES, declaration!);
    return scope?.kind() === "program" ? scope : (scope?.field("body") ?? scope);
  }
  if (["function_declaration", "generator_function_declaration", "class_declaration"].includes(kind) && same(parent.field("name"))) return enclosing([...BLOCK_SCOPES, ...FUNCTION_SCOPES], parent);
  if (["function_expression", "function", "generator_function", "class"].includes(kind) && same(parent.field("name"))) return parent;
  if (["formal_parameters", "required_parameter", "optional_parameter"].includes(upKind) || ["formal_parameters", "required_parameter", "optional_parameter"].includes(kind)) return enclosing(FUNCTION_SCOPES, site);
  if (kind === "arrow_function" && same(parent.field("parameter"))) return parent;
  if (kind === "catch_clause" || upKind === "catch_clause") return enclosing(["catch_clause"], site) ?? parent;
  if (["import_specifier", "import_clause", "namespace_import"].includes(kind)) return enclosing([], parent);
  return null;
}

/** The references to `require` that resolve to the module's free (unbound) `require`. */
function freeRequireReferences(root: SgNode): SgNode[] {
  const occurrences = root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier" }, { kind: "shorthand_property_identifier_pattern" }], regex: "^require$" } });
  const scopes: SgNode[] = [];
  const references: SgNode[] = [];
  for (const id of occurrences) {
    // `const { require } = …` binds it; `({ require })` in an expression reads it.
    const scope = id.kind() === "shorthand_property_identifier" ? null : bindingScope(id);
    if (scope) scopes.push(scope);
    else references.push(id);
  }
  const contains = (outer: SgNode, inner: SgNode) => outer.range().start.index <= inner.range().start.index && outer.range().end.index >= inner.range().end.index;
  return references.filter((ref) => !scopes.some((scope) => contains(scope, ref)));
}

/** What rewrites() `fallback` rules become: not applied yet (the build warns too, with the rules it got). */
const FALLBACK_REWRITES_GAP =
  "next.config's rewrites() returns `fallback` rules: the migrated app doesn't apply them yet. Next.js runs them when no page, file or dynamic route serves the URL; here that URL answers 404. Serve those paths with a page or route (a catch-all), or proxy.ts.";

/** A `fallback` key in next.config's rewrites (a method, a property, a function it's assigned): flagged by line. */
function fallbackRewriteFlags(root: SgNode, file: string): { file: string; line: number; why: string }[] {
  const inRewrites = (node: SgNode) => {
    for (let up = node.parent(); up; up = up.parent()) {
      const kind = String(up.kind());
      const name = kind === "method_definition" ? up.field("name")?.text() : kind === "pair" ? up.field("key")?.text() : kind === "variable_declarator" || kind === "function_declaration" ? up.field("name")?.text() : undefined;
      if (name !== undefined && name.replace(/^["']|["']$/g, "") === "rewrites") return true;
    }
    return false;
  };
  return root
    .findAll({ rule: { any: [{ kind: "pair" }, { kind: "shorthand_property_identifier" }] } })
    .filter((node) => (node.kind() === "pair" ? node.field("key")?.text().replace(/^["']|["']$/g, "") : node.text()) === "fallback" && inRewrites(node))
    .map((node) => ({ file, line: node.range().start.line + 1, why: FALLBACK_REWRITES_GAP }));
}

/** A headers() rule whose header name has a param in it: not sent (a request would choose the name). */
const PARAM_HEADER_KEY_GAP =
  "next.config's headers() names a header with a param in it: the migrated app doesn't send that header. Next.js fills the name from the request, which lets a request choose the header's name (set-cookie, location, an internal header); write the name out.";

/** Each `key` in next.config's headers() whose literal name has a param in it (`key: "x-:name"`), by line. */
function paramHeaderKeyFlags(root: SgNode, file: string): { file: string; line: number; why: string }[] {
  const inHeaders = (node: SgNode) => {
    for (let up = node.parent(); up; up = up.parent()) {
      const kind = String(up.kind());
      const name = kind === "method_definition" ? up.field("name")?.text() : kind === "pair" ? up.field("key")?.text() : kind === "variable_declarator" || kind === "function_declaration" ? up.field("name")?.text() : undefined;
      if (name !== undefined && name.replace(/^["']|["']$/g, "") === "headers") return true;
    }
    return false;
  };
  return root
    .findAll({ rule: { kind: "pair" } })
    .filter((pair) => {
      const value = pair.field("value");
      return pair.field("key")?.text().replace(/^["']|["']$/g, "") === "key" && (value?.kind() === "string" || value?.kind() === "template_string") && /:[A-Za-z_]/.test(value.text()) && inHeaders(pair);
    })
    .map((pair) => ({ file, line: pair.range().start.line + 1, why: PARAM_HEADER_KEY_GAP }));
}

/** What a branch on the production server's phase becomes: it never runs (the config is called only at build). */
const SERVER_PHASE_GAP =
  "next.config reads the production server's phase (PHASE_PRODUCTION_SERVER, \"phase-production-server\"), and that branch won't run: the migrated app calls the config once, when it builds, with PHASE_PRODUCTION_BUILD (PHASE_DEVELOPMENT_SERVER in vite dev), and the built server uses that result, as Next.js's standalone output does. Under `next start`, Next.js loads it again with this phase for its server's own options (its headers(), redirects(), rewrites() and env still come from the build, as here). Move what the branch sets into the build's, or read the value at request time in the app.";

/** Every line where next.config reads PHASE_PRODUCTION_SERVER, by its constant or its string value. */
function serverPhaseFlags(root: SgNode, file: string): { file: string; line: number; why: string }[] {
  const lines = new Set<number>();
  for (const node of root.findAll({ rule: { any: [{ kind: "identifier", regex: "^PHASE_PRODUCTION_SERVER$" }, { kind: "property_identifier", regex: "^PHASE_PRODUCTION_SERVER$" }, { kind: "string_fragment", regex: "^phase-production-server$" }] } })) {
    const parent = String(node.parent()?.kind() ?? "");
    // Its import or destructuring from next/constants names it; a use reads it.
    if (["import_specifier", "pair_pattern"].includes(parent)) continue;
    if (node.kind() === "property_identifier" && parent !== "member_expression") continue;
    lines.add(node.range().start.line + 1);
  }
  return [...lines].sort((a, b) => a - b).map((line) => ({ file, line, why: SERVER_PHASE_GAP }));
}

/** CommonJS features app.config.ts, an ES module, doesn't have, used through the module's free names. */
function commonJsOnlyUses(root: SgNode): { name: string; line: number }[] {
  const uses: { name: string; line: number }[] = [];
  const free = new Set(freeRequireReferences(root).map((ref) => ref.range().start.index));
  const line = (node: SgNode) => node.range().start.line + 1;
  // CommonJS's module, unless the config binds its own; and names it's copied to (`const m = module`).
  const aliases = new Set<string>();
  if (!boundNames(root).has("module")) aliases.add("module");
  for (const declarator of root.findAll({ rule: { kind: "variable_declarator" } })) {
    const value = declarator.field("value");
    const name = declarator.field("name");
    if (value?.kind() !== "identifier" || value.text() !== "module" || !aliases.has("module") || !name) continue;
    if (name.kind() === "identifier") aliases.add(name.text());
    // const { require: r, id } = module: each key is a read of module's property.
    if (name.kind() === "object_pattern")
      for (const part of name.children()) {
        const key = part.kind() === "pair_pattern" ? part.field("key")?.text().replace(/^["'`]|["'`]$/g, "") : part.kind() === "shorthand_property_identifier_pattern" ? part.text() : part.kind() === "object_assignment_pattern" ? part.field("left")?.text() : undefined;
        if (key && key !== "exports") uses.push({ name: `module.${key}`, line: line(part) });
      }
  }
  // module.x, module?.x, module["x"], module[`x`] (and require.main, require["main"] through the free require).
  const property = (node: SgNode): string | undefined => {
    if (node.kind() === "member_expression") return node.field("property")?.text();
    const index = node.field("index");
    if (!index) return undefined;
    if (["string", "template_string"].includes(String(index.kind())) && !index.children().some((part) => part.kind() === "template_substitution"))
      return index.children().find((part) => part.kind() === "string_fragment")?.text() ?? "";
    return `[${index.text()}]`;
  };
  for (const access of root.findAll({ rule: { any: [{ kind: "member_expression" }, { kind: "subscript_expression" }] } })) {
    const object = access.field("object");
    if (object?.kind() !== "identifier") continue;
    const key = property(access);
    if (key === undefined) continue;
    const named = (base: string) => (key.startsWith("[") ? `${base}${key}` : `${base}.${key}`);
    if (aliases.has(object.text()) && key !== "exports")
      uses.push({ name: object.text() === "module" ? named("module") : `${named("module")} (through ${object.text()})`, line: line(access) });
    if (object.text() === "require" && key === "main" && free.has(object.range().start.index)) uses.push({ name: "require.main", line: line(access) });
  }
  return uses.sort((a, b) => a.line - b.line);
}

/** Every name the module binds anywhere: declarations, imports, parameters, catch clauses, destructuring. */
function boundNames(root: SgNode): Set<string> {
  const names = new Set<string>();
  const binders = ["function_declaration", "generator_function_declaration", "class_declaration", "function_expression", "class"];
  for (const id of root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier_pattern" }] } })) {
    const parent = id.parent();
    if (!parent) continue;
    const kind = String(parent.kind());
    const isField = (field: string) => {
      const node = parent.field(field);
      return !!node && node.range().start.index === id.range().start.index && node.kind() === id.kind();
    };
    // A default value (`(dir = __dirname) => …`, `{ a = __dirname }`) reads the name.
    if ((["assignment_pattern", "object_assignment_pattern"].includes(kind) && isField("right")) || (["required_parameter", "optional_parameter"].includes(kind) && isField("value"))) continue;
    if (
      (kind === "variable_declarator" && isField("name")) ||
      (binders.includes(kind) && isField("name")) ||
      id.kind() === "shorthand_property_identifier_pattern" ||
      ["import_specifier", "import_clause", "namespace_import", "formal_parameters", "required_parameter", "optional_parameter", "catch_clause", "array_pattern", "rest_pattern", "assignment_pattern", "pair_pattern"].includes(kind) ||
      (kind === "arrow_function" && isField("parameter")) ||
      (kind === "for_in_statement" && isField("left") && !!parent.field("kind"))
    )
      names.add(id.text());
  }
  return names;
}

const CONFIG_FUNCTION_KINDS = [
  "arrow_function",
  "function_expression",
  "function_declaration",
];

/**
 * A CommonJS next.config's top-level `const x = require("m")` of next/* modules and of the wrappers' packages
 * goes (as their imports do), and `require("next/constants")` becomes an import of its stand-in, a TypeScript
 * module only an import loads. Every other require() stays a call: app.config gets a real require
 * (withoutCommonJsGlobals), so it runs as it did in next.config.
 */
function requiresAsImports(
  root: SgNode,
  constantsImport: string,
  wrappers: readonly string[],
): TextEdit[] {
  const edits: TextEdit[] = [];
  // Only calls of the module's free require: a require the config binds itself does what it does.
  const free = new Set(freeRequireReferences(root).map((ref) => ref.range().start.index));
  for (const child of root.children()) {
    if (
      child.kind() !== "lexical_declaration" &&
      child.kind() !== "variable_declaration"
    )
      continue;
    const declarators = child
      .children()
      .filter((c) => c.kind() === "variable_declarator");
    if (declarators.length !== 1) continue;
    const name = declarators[0]!.field("name");
    const value = declarators[0]!.field("value");
    if (
      !name ||
      value?.kind() !== "call_expression" ||
      value.field("function")?.text() !== "require" ||
      !free.has(value.field("function")!.range().start.index)
    )
      continue;
    const arg = value
      .field("arguments")
      ?.children()
      .find((c) => c.isNamed());
    if (arg?.kind() !== "string") continue;
    const source = arg.text().slice(1, -1);
    if (
      source !== "next/constants" &&
      (source === "next" ||
        source.startsWith("next/") ||
        wrappers.includes(name.text()))
    ) {
      edits.push({ ...range(child), text: "" });
      continue;
    }
    let clause: string | null = null;
    if (name.kind() === "identifier") clause = name.text();
    else if (name.kind() === "object_pattern") {
      const parts = name.children().filter((c) => c.isNamed());
      const names = parts.map((part) => {
        if (part.kind() === "shorthand_property_identifier_pattern")
          return part.text();
        if (part.kind() === "pair_pattern") {
          const key = part.field("key");
          const local = part.field("value");
          return key?.kind() === "property_identifier" &&
            local?.kind() === "identifier"
            ? `${key.text()} as ${local.text()}`
            : null;
        }
        return null;
      });
      if (names.every(Boolean)) clause = `{ ${names.join(", ")} }`;
    }
    if (!clause || source !== "next/constants") continue;
    edits.push({
      ...range(child),
      text: `import ${clause} from ${JSON.stringify(constantsImport)};`,
    });
  }
  return edits;
}

/** The value of the top-level `const name = value`, or null. */
function topLevelValue(root: SgNode, name: string): SgNode | null {
  for (const child of root.children()) {
    if (
      child.kind() !== "lexical_declaration" &&
      child.kind() !== "variable_declaration"
    )
      continue;
    for (const declarator of child
      .children()
      .filter((c) => c.kind() === "variable_declarator")) {
      if (declarator.field("name")?.text() === name)
        return declarator.field("value");
    }
  }
  return null;
}

/** Import statements of `root` whose bindings `code` uses, rebuilt with only those names. */
function importsUsedBy(root: SgNode, code: string): string[] {
  const out: string[] = [];
  for (const statement of root.findAll({
    rule: { kind: "import_statement" },
  })) {
    const names = statement
      .findAll({ rule: { kind: "identifier" } })
      .map((i) => i.text());
    if (names.some((n) => new RegExp(`\\b${n}\\b`).test(code)))
      out.push(statement.text());
  }
  return out;
}

/** Names app.config.ts's appended export calls: never pruned. */
const KEPT_CONFIG_NAMES = new Set(["config", "nextConfigFunction"]);

/** Node's path functions and url's fileURLToPath compute a value and do nothing else. */
const PURE_PATH_FUNCTIONS = /^(dirname|resolve|join|basename|extname|relative|normalize)$/;

/**
 * The callees that are pure in this module: `<x>.dirname(...)` and friends where `x` is imported from
 * "path" or "node:path" (default or namespace), and `fileURLToPath` imported from "url" or "node:url".
 */
function pureCallees(root: SgNode): (callee: string) => boolean {
  const pathNames = new Set<string>();
  const urlNames = new Set<string>();
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source")?.text().slice(1, -1);
    const clause = statement.children().find((c) => c.kind() === "import_clause");
    if (!clause) continue;
    if (source === "path" || source === "node:path") {
      const local = clause.children().find((c) => c.kind() === "identifier")?.text() ?? clause.find({ rule: { kind: "namespace_import" } })?.find({ rule: { kind: "identifier" } })?.text();
      if (local) pathNames.add(local);
    }
    if (source === "url" || source === "node:url")
      for (const specifier of clause.findAll({ rule: { kind: "import_specifier" } }))
        if (specifier.field("name")?.text() === "fileURLToPath") urlNames.add((specifier.field("alias") ?? specifier.field("name"))!.text());
  }
  return (callee) => {
    const [object, method, ...rest] = callee.split(".");
    if (method === undefined) return urlNames.has(callee);
    return !rest.length && pathNames.has(object ?? "") && PURE_PATH_FUNCTIONS.test(method);
  };
}

/** Expressions that can't run code when evaluated: literals, names, member reads, functions, operators, pure calls. */
function sideEffectFree(node: SgNode | null | undefined, pure: (callee: string) => boolean): boolean {
  if (!node) return true;
  const kind = String(node.kind());
  if (kind === "call_expression") {
    const callee = node.field("function")?.text() ?? "";
    return pure(callee) && sideEffectFree(node.field("arguments"), pure);
  }
  // new URL(...) builds a value and nothing else (next.config's `new URL("../..", import.meta.url)` for a root).
  if (kind === "new_expression" && node.field("constructor")?.text() === "URL") return sideEffectFree(node.field("arguments"), pure);
  if (/^(new_expression|await_expression|assignment_expression|augmented_assignment_expression|update_expression|yield_expression|tagged_template|import)$/.test(kind)) return false;
  if (kind === "unary_expression" && node.text().startsWith("delete")) return false;
  if (/^(arrow_function|function_expression|function|class)$/.test(kind)) return true;
  // A property read can run a getter, and a spread runs getters and iterators; reads of import.meta
  // and process.env don't.
  if (kind === "member_expression") return /^(import\.meta|process\.env)(\??\.\w+)*$/.test(node.text());
  if (kind === "subscript_expression")
    return /^process\.env$/.test(node.field("object")?.text() ?? "") && sideEffectFree(node.field("index"), pure);
  if (kind === "spread_element") return false;
  return node.children().every((child) => sideEffectFree(child, pure));
}

/**
 * Removes imports and top-level `const`s that nothing references any more, until none is left. Read from
 * the syntax tree: a reference is an identifier, a type name or a shorthand property, so names in strings, regexes,
 * comments, property names and object keys don't count. A `const` whose initializer may have side effects
 * stays, used or not, unless it is (or calls) a Next.js config plugin the migration drops (`droppedWrappers`).
 */
function dropUnused(text: string, droppedWrappers: readonly string[] = []): string {
  // The Next.js config plugins the migration drops: building or calling one is gone with it by design.
  const dropped = new Set(droppedWrappers);
  for (let pass = 0; pass < 10; pass++) {
    const root = parse({ text, path: "app.config.ts", language: "typescript" }).root();
    const references = new Map<string, number>();
    for (const node of root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier" }, { kind: "type_identifier" }] } }))
      references.set(node.text(), (references.get(node.text()) ?? 0) + 1);
    // Each binding's own declaration is one of its identifiers.
    const used = (name: string) => (references.get(name) ?? 0) > 1;
    const pureCallee = pureCallees(root);
    const pure = (callee: string) => dropped.has(callee) || pureCallee(callee);
    const edits: Edit[] = [];
    for (const statement of root.children()) {
      if (statement.kind() === "import_statement") {
        const clause = statement.children().find((c) => c.kind() === "import_clause");
        if (!clause) continue; // a side-effect import
        const typeOnly = /^import\s+type\b/.test(statement.text());
        const defaultName = clause.children().find((c) => c.kind() === "identifier")?.text();
        const namespace = clause.find({ rule: { kind: "namespace_import" } });
        const namespaceName = namespace?.find({ rule: { kind: "identifier" } })?.text();
        const named = clause.findAll({ rule: { kind: "import_specifier" } }).map((specifier) => ({
          text: specifier.text(),
          local: (specifier.field("alias") ?? specifier.field("name"))?.text() ?? "",
        }));
        const keepDefault = defaultName && used(defaultName) ? defaultName : null;
        const keepNamespace = namespaceName && used(namespaceName) ? namespace!.text() : null;
        const keepNamed = named.filter((n) => used(n.local));
        const total = (defaultName ? 1 : 0) + (namespaceName ? 1 : 0) + named.length;
        const kept = (keepDefault ? 1 : 0) + (keepNamespace ? 1 : 0) + keepNamed.length;
        if (kept === total) continue;
        if (!kept) {
          edits.push(remove(statement));
          continue;
        }
        const source = statement.field("source")?.text() ?? "";
        const parts = [keepDefault, keepNamespace, keepNamed.length ? `{ ${keepNamed.map((n) => n.text).join(", ")} }` : null].filter(Boolean);
        edits.push(replace(statement, `import ${typeOnly ? "type " : ""}${parts.join(", ")} from ${source};`));
        continue;
      }
      if (statement.kind() !== "lexical_declaration" || !statement.text().startsWith("const")) continue;
      const declarators = statement.children().filter((c) => c.kind() === "variable_declarator");
      const name = declarators.length === 1 ? declarators[0]!.field("name") : null;
      if (name?.kind() !== "identifier" || KEPT_CONFIG_NAMES.has(name.text()) || used(name.text())) continue;
      if (!dropped.has(name.text()) && !sideEffectFree(declarators[0]!.field("value"), pure)) continue;
      edits.push(remove(statement));
    }
    if (!edits.length) break;
    text = root.commitEdits(edits);
  }
  return text;
}

interface ViteConfigInput {
  /** The module the built server's config comes from (app.config, or app.runtime.config without build-only plugins). */
  runtimeConfig?: string;
  rscRequestEntry?: string | null;
  facts: ConfigFacts;
  buildStatements: string[];
  buildImports: string[];
  /** Specifier → support file (relative to the app), for workspace packages that import next/*. */
  aliases: Record<string, string>;
  /** Specifier → package, for modules Next.js provided that another package replaces (server-only, next/og). */
  packageAliases: Record<string, string>;
  /** tsconfig.json `paths`, which Next.js applies to every file it compiles, workspace packages included. */
  tsconfigPaths: Readonly<Record<string, readonly string[]>>;
  /** Nitro runtime plugins (the migrated instrumentation file). */
  nitroPlugins: string[];
  /** Reads of fonts and images the build inlines, with paths relative to the app. */
  inlinedReads?: {
    module: string;
    text: string;
    file: string;
    sync: boolean;
    response?: boolean;
  }[];
  runtimeAssets?: readonly FromStep<RuntimeAssetRead>[];
  runtimePackages?: readonly string[];
  workspaceDepth?: number;
  traceRoutes?: readonly string[];
  /** More resolve.alias entries (fonts.css's geist font files) and the imports they need. */
  extraAliases?: { imports: string[]; lines: string[] }[];
  /** Packages the old framework kept out of the server bundle by default. */
  serverExternals: readonly string[];
  serverFileAssetPackages: readonly string[];
  nextPeers: readonly string[];
  clientReferenceFiles: readonly string[];
}

/** resolve.alias entries that point next/* (and next/*.js, which packages built as Node ESM import) at the support modules. */
function nextAliasLines(aliases: Record<string, string>): string[] {
  return Object.entries(aliases).map(
    ([from, to]) =>
      `      { find: /^${from.replace(/[/.]/g, "\\$&")}(\\.js)?$/, replacement: fileURLToPath(new URL(${JSON.stringify(`./${to}`)}, import.meta.url)) },`,
  );
}

/**
 * An existing vitest config with the same next/* aliases as vite.config.ts, and
 * `inline` (packages that import next/* themselves) run through Vite so the
 * aliases reach them. Null when the config isn't a `defineConfig({ ... })` call
 * this can edit as text.
 */
/** The index of the brace closing the one at `open`, skipping strings and comments; -1 when there is none. */
function matchingBrace(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const char = text[i]!;
    if (char === '"' || char === "'" || char === "`") {
      for (i++; i < text.length && text[i] !== char; i++)
        if (text[i] === "\\") i++;
    } else if (char === "/" && text[i + 1] === "/")
      i = text.indexOf("\n", i) === -1 ? text.length : text.indexOf("\n", i);
    else if (char === "/" && text[i + 1] === "*")
      i =
        text.indexOf("*/", i) === -1 ? text.length : text.indexOf("*/", i) + 1;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return i;
  }
  return -1;
}

function migrateVitestConfig(
  text: string,
  aliasLines: string[],
  inline: string[],
): string | null {
  if (
    !/defineConfig\(\s*\{/.test(text) ||
    (inline.length && /\bserver\s*:/.test(text))
  )
    return null;
  let out = text;
  const entries = aliasLines.join("\n");
  const objectAlias = /\balias\s*:\s*\{/.exec(out);
  if (/\balias\s*:\s*\[/.test(out))
    out = out.replace(/(\balias\s*:\s*\[)[ \t]*\n?/, `$1\n${entries}\n`);
  else if (objectAlias) {
    const open = objectAlias.index + objectAlias[0].length - 1;
    const close = matchingBrace(out, open);
    if (close === -1) return null;
    out = `${out.slice(0, objectAlias.index)}alias: [\n      ...Object.entries(${out.slice(open, close + 1)}).map(([find, replacement]) => ({ find, replacement })),\n${entries}\n    ]${out.slice(close + 1)}`;
  } else if (/\bresolve\s*:\s*\{/.test(out))
    out = out.replace(
      /(\bresolve\s*:\s*\{)[ \t]*\n?/,
      `$1\n    alias: [\n${entries}\n    ],\n`,
    );
  else if (/\balias\s*:/.test(out)) return null;
  else
    out = out.replace(
      /(defineConfig\(\s*\{)[ \t]*\n?/,
      `$1\n  resolve: {\n    alias: [\n${entries}\n    ],\n  },\n`,
    );
  if (inline.length) {
    const server = `server: { deps: { inline: [${inline.map((name) => JSON.stringify(name)).join(", ")}] } },`;
    if (/\btest\s*:\s*\{/.test(out))
      out = out.replace(
        /(\btest\s*:\s*\{)[ \t]*\n?/,
        `$1\n    // Packages that import next/* themselves: Vitest loads dependencies outside Vite, past the aliases.\n    ${server}\n`,
      );
    else
      out = out.replace(
        /(defineConfig\(\s*\{)[ \t]*\n?/,
        `$1\n  test: { ${server} },\n`,
      );
  }
  if (!/\bfileURLToPath\b[^\n]*from\s*["'](node:)?url["']/.test(out))
    out = `import { fileURLToPath } from "node:url";\n${out}`;
  return out;
}

function viteConfigText({
  facts,
  buildStatements,
  buildImports,
  aliases,
  packageAliases,
  tsconfigPaths,
  nitroPlugins,
  inlinedReads = [],
  runtimeAssets = [],
  runtimePackages = [],
  workspaceDepth = 0,
  traceRoutes = [],
  extraAliases = [],
  serverExternals,
  serverFileAssetPackages,
  nextPeers,
  clientReferenceFiles,
  runtimeConfig = "./app.config",
  rscRequestEntry,
}: ViteConfigInput): string {
  const babelPresets = facts.reactCompiler
    ? [
        "reactCompilerPreset(((appConfig as { reactCompiler?: unknown }).reactCompiler === true ? {} : (appConfig as { reactCompiler?: unknown }).reactCompiler) as Parameters<typeof reactCompilerPreset>[0])",
      ]
    : [];
  const babelPlugins = facts.lingui
    ? ['"@lingui/babel-plugin-lingui-macro"']
    : [];
  const usesBabel = babelPresets.length + babelPlugins.length > 0;
  // Own files keep Next's semantics regardless of suffix; still use exact
  // paths rather than weakening Start's defaults for files added later.
  const startVite = start().vitePlugins({ rsc: true, serverFileExclusions: clientReferenceFiles, startEntry: "start/next-page-request", clientEntry: "start/client" });
  const imports = [
    `import { existsSync${inlinedReads.length || facts.runtimeFiles ? ", readFileSync" : ""}${facts.runtimeFiles ? ", constants as fsConstants, copyFileSync, mkdirSync, realpathSync, statSync, writeFileSync" : ""} } from "node:fs";`,
    ...(facts.runtimeFiles ? ['import { spawnSync } from "node:child_process";'] : []),
    ...(facts.runtimeFiles ? ['import { createRequire as buildRequire } from "node:module";'] : []),
    ...(facts.runtimeFiles ? ['import { globSync } from "tinyglobby";'] : []),
    'import * as nodePath from "node:path";',
    'import { fileURLToPath, pathToFileURL } from "node:url";',
    `import { defineConfig, ${facts.jsxInJs ? "transformWithOxc, " : ""}type Plugin, type PluginOption } from "vite";`,
    startVite.imports[0]!,
    `import viteReact${facts.reactCompiler ? ", { reactCompilerPreset }" : ""} from "@vitejs/plugin-react";`,
    startVite.imports[1]!,
    'import { nitro } from "nitro/vite";',
    ...(usesBabel ? ['import babel from "@rolldown/plugin-babel";'] : []),
    ...(facts.lingui ? ['import { lingui } from "@lingui/vite-plugin";'] : []),
    ...(facts.tailwind ? ['import tailwindcss from "@tailwindcss/vite";'] : []),
    ...(facts.svgr ? ['import svgr from "vite-plugin-svgr";'] : []),
    ...(facts.mdx?.options ? ['import mdx from "@mdx-js/rollup";', ...facts.mdx.imports] : []),
    ...(facts.workflow ? ['import { workflow } from "workflow/vite";'] : []),
    ...buildImports.filter(
      (i) =>
        !/^import\s*\{\s*fileURLToPath\s*\}\s*from\s*["'](node:)?url["']/.test(
          i,
        ),
    ),
    ...extraAliases.flatMap((a) => a.imports),
    'import appConfig from "./app.config";',
    'import { appEnv } from "./src/start/app-env";',
    'import { clientStylesheetNames } from "./src/start/client-stylesheets";',
    'import { actionReferenceEnvironments, basePathDev, devServer, flightControlDigests, forwardedHeadersDev } from "./src/start/dev-server";',
    'import { lazyRequireExternals, optionalRequiresInDeps } from "./src/start/server-externals";',
    'import { serverFunctionPages } from "./src/start/server-function-pages";',
    'import { runtimeEnvBuild } from "./src/start/runtime-env-build";',
    ...(facts.proxyAssets ? ['import { staticProxyDev } from "./src/start/static-proxy-dev";'] : []),
    'import { nextConfigAtBuild } from "./src/start/next-config-at-build";',
  ];
  const plugins = [
    "forwardedHeadersDev()",
    "basePathDev(basePath)",
    ...(facts.proxyAssets ? ["staticProxyDev(basePath)"] : []),
    ...(facts.runtimeFiles ? ["runtimeFileReads()"] : []),
    ...(facts.jsxInJs ? ["jsxInJs()"] : []),
    ...(facts.tailwind ? ["tailwindcss()"] : []),
    "packageAliases()",
    // next.config's runtime options, evaluated once as the app builds, as Next.js does (src/start/next-config-at-build.ts).
    `nextConfigAtBuild(() => import(${JSON.stringify(runtimeConfig)}))`,
    ...(facts.svgr ? ['svgr({ include: "**/*.svg" })'] : []),
    ...(facts.mdx ? [mdxPlugin(facts.mdx)] : []),
    "sourceModuleUrls()",
    "clientStylesheetNames()",
    ...(inlinedReads.length ? ["inlineAssetReads()"] : []),
    // Which pages include each server action, read from every module Vite transforms (enforce: "pre",
    // ahead of Start's compiler and the RSC plugin, so it reads the source's own imports).
    "serverFunctionPages()",
    ...startVite.plugins,
    ...(facts.proxyAssets ? ["rscProxy()"] : []),
    'appEnv(appConfig as { env?: Record<string, unknown> }, "app.config.ts")',
    'actionReferenceEnvironments(fileURLToPath(new URL("./src/start/action-references.ts", import.meta.url)))',
    'flightControlDigests(fileURLToPath(new URL("./src/start/flight-control.ts", import.meta.url)))',
    `...devServer({ appDir: fileURLToPath(new URL(".", import.meta.url)), replacedModules: Object.keys(replacedModules), nextPeers: ${JSON.stringify(nextPeers)}, serverExternals: [...nextServerExternals, ...((appConfig as { serverExternalPackages?: string[] }).serverExternalPackages ?? [])].filter((p) => !transpilePackages.includes(p)) })`,
    ...(facts.workflow ? ["...workflowOnce()"] : []),
    "lazyRequireExternals()",
    "runtimeEnvBuild()",
    `nitro({ wasm: false, ${facts.proxyAssets ? 'buildAssetsDir: "_next/static", ' : ""}traceDeps: workerPackageTraces, ${facts.runtimeFiles ? "hooks: { compiled: (nitro) => copyRuntimeFiles(nitro.options.output.dir) }, " : ""}features: { fastResponse: false }, handlers: basePath ? [{ route: "", handler: "./${STAND_INS_DIR}/base-path-middleware.ts", middleware: true }] : []${facts.workflow ? ', workspaceDir: fileURLToPath(new URL(".", import.meta.url))' : ""}${nitroPlugins.length ? `, plugins: ${JSON.stringify(nitroPlugins.map((p) => `./${p}`))}` : ""} })`,
    "viteReact()",
    ...(usesBabel
      ? [
          `babel({ ${babelPresets.length ? `presets: [${babelPresets.join(", ")}], ` : ""}${babelPlugins.length ? `plugins: [${babelPlugins.join(", ")}]` : ""} })`,
        ]
      : []),
    ...(facts.lingui ? ["lingui()"] : []),
  ];
  const alias = nextAliasLines(aliases)
    .concat(
      pathAliases(tsconfigPaths),
      extraAliases.flatMap((a) => a.lines),
    )
    .join("\n");
  const text = `// Written by the Next.js to TanStack Start codemod from next.config.
// First: next.config's own imports (now app.config.ts's) read the .env files' values, as they did under Next.js.
import "./src/start/load-env";
${imports.join("\n")}
// The server functions' list of other origins, checked as the app builds: an entry that could never match fails
// the build, named, rather than every request of the built server (which loads it lazily).
import "./src/start/allowed-origins";

${buildStatements.join("\n")}

// next.config's turbopack.resolveAlias: plugins such as next-intl's put their module aliases there.
// Relative targets are the app's files.
function turbopackAliases(): { find: RegExp; replacement: string }[] {
  const config = appConfig as { turbopack?: { resolveAlias?: Record<string, unknown> }; experimental?: { turbo?: { resolveAlias?: Record<string, unknown> } } };
  return Object.entries({ ...config.experimental?.turbo?.resolveAlias, ...config.turbopack?.resolveAlias }).flatMap(([find, target]) => {
    const value = typeof target === "string" ? target : Array.isArray(target) ? target[0] : (target as { default?: unknown } | null)?.default;
    if (typeof value !== "string" || find.includes("*")) return [];
    const replacement = value.startsWith(".") ? fileURLToPath(new URL(value, import.meta.url)) : value;
    return [{ find: new RegExp(\`^\${find.replace(/[.+?^\${}()|[\\]\\\\/]/g, "\\\\$&")}$\`), replacement }];
  });
}

// Modules Next.js provided that another package replaces. A plugin, not resolve.alias, so it runs before
// @vitejs/plugin-rsc, which would otherwise reject server-only in server functions and server routes.
const replacedModules: Record<string, string> = ${JSON.stringify(packageAliases, null, 2).replace(/\n/g, "\n")};

function packageAliases(): Plugin {
  return {
    name: "next-to-start:replaced-modules",
    enforce: "pre",
    resolveId: {
      order: "pre",
      handler(source, importer, options) {
        const specifier = source.replace(/\\.js$/, "");
        // Next.js renders client components on the server too, so "client-only" only rejects server components.
        if (specifier === "client-only" && this.environment.name === "ssr") return EMPTY_MODULE;
        const target = replacedModules[source] ?? replacedModules[specifier];
        // Start's marker exports are import-only; CommonJS packages may require Next's markers.
        // Keep Start's environment protection but resolve the replacement under import conditions.
        const marker = specifier === "server-only" || specifier === "client-only";
        return target ? this.resolve(target, importer, { ...options, kind: marker && options.kind === "require-call" ? "import-statement" : options.kind, skipSelf: true }) : null;
      },
    },
    load: (id) => (id === EMPTY_MODULE ? "export {};" : null),
  };
}

const EMPTY_MODULE = "\\0next-to-start:empty";

${facts.proxyAssets ? `// Nitro compiles its public-file guard directly, outside the SSR build. Point its import
// at the built RSC entry so Nitro follows and packages it rather than emitting a late
// import into a Vite-only staging directory that isn't in .output.
function rscProxy(): Plugin {
  const id = ${JSON.stringify(RSC_PROXY)};
  let rscOutput: string;
  return {
    name: "next-to-start:rsc-proxy",
    configResolved(config) {
      const rsc = config.environments["rsc"];
      if (!rsc) throw new Error("The migrated proxy needs Start's RSC environment.");
      rscOutput = rsc.build.outDir;
    },
    resolveId(source) {
      if (source !== id) return;
      if (this.environment.config.consumer === "client") this.error("proxy.ts is server-only");
      return "\\0" + id;
    },
    load(source) {
      if (source !== "\\0" + id) return;
      if (this.environment.name === "nitro" && this.environment.mode === "build") {
        return "export { proxyModule } from " + JSON.stringify(nodePath.resolve(rscOutput, "${RSC_REQUEST_ENTRY}.js"));
      }
      return 'export const { proxyModule } = await import.meta.viteRsc.loadModule("rsc", "${RSC_REQUEST_ENTRY}");';
    },
  };
}

` : ""}\
${facts.workflow ? WORKFLOW_ONCE : ""}${facts.jsxInJs ? JSX_IN_JS : ""}${inlinedReads.length ? inlineAssetReadsText(inlinedReads) : ""}${inlinedReads.length || facts.runtimeFiles ? SYNTAX_MATCHES : ""}${facts.runtimeFiles ? runtimeFileReadsText(runtimeAssets, workspaceDepth, traceRoutes) : ""}// webpack gives server modules their source file as import.meta.url, so packages that read files next to
// their source (fonts, images, with outputFileTracingIncludes) keep working. Vite gives the chunk's URL.
function sourceModuleUrls(): Plugin {
  return {
    name: "next-to-start:source-module-urls",
    applyToEnvironment: (environment) => environment.config.consumer === "server",
    transform(code, id) {
      const file = id.split("?")[0] ?? id;
      if (id.includes("/node_modules/") || !code.includes("import.meta.url") || !/\\.[cm]?[jt]sx?$/.test(file)) return null;
      return code.replaceAll("import.meta.url", JSON.stringify(pathToFileURL(file).href));
    },
  };
}

// Next.js keeps these packages external on the server by default (native addons, packages that read
// their own files at runtime), plus the app's serverExternalPackages; transpilePackages are bundled.
// @vercel/og replaces next/og and reads its own font/wasm.
const nextServerExternals = ${JSON.stringify([...serverExternals, "@vercel/og"]).replace(/","/g, '", "')};
const transpilePackages = (appConfig as { transpilePackages?: string[] }).transpilePackages ?? [];
// An external import keeps its bare name, which the server resolves from the app's directory; a package
// only a workspace package depends on (pnpm doesn't hoist it) is bundled instead.
const resolvableFromApp = (name: string) => {
  for (let dir = fileURLToPath(new URL(".", import.meta.url)); ; dir = nodePath.dirname(dir)) {
    if (existsSync(nodePath.join(dir, "node_modules", name, "package.json"))) return true;
    if (nodePath.dirname(dir) === dir) return false;
  }
};
const serverResolve = {
  external: [...nextServerExternals, ...((appConfig as { serverExternalPackages?: string[] }).serverExternalPackages ?? [])].filter((p) => !transpilePackages.includes(p) && resolvableFromApp(p)),
  noExternal: transpilePackages,
};
// These dependencies resolve workers or runtime assets from their original install. Do not
// force Nitro to trace every Vite external: it can bundle ordinary dependencies
// and choose their correct runtime entry points itself.
const serverFileAssets = new Set(${JSON.stringify(serverFileAssetPackages)});
const workerPackageTraces = serverResolve.external.filter((p) => serverFileAssets.has(p));${runtimePackages.length ? `
// Runtime consumers such as Twoslash need the physical compiler and declarations, not only bundled JS.
workerPackageTraces.push(...${JSON.stringify(runtimePackages)}.filter(resolvableFromApp).map((p) => p + "*"));` : ""}

// The SSR build imports the RSC build as index.js; in a package that isn't "type": "module", Vite would name it index.mjs.
const serverBuild = { rolldownOptions: { output: { entryFileNames: "[name].js", chunkFileNames: "assets/[name]-[hash].js" } } };
const basePath = (appConfig as { basePath?: string }).basePath || "";
const keepTrailingSlash = Boolean(basePath) || (appConfig as { skipTrailingSlashRedirect?: boolean }).skipTrailingSlashRedirect === true;

export default defineConfig({
  // Start derives its router and server function base paths from Vite's base.
  base: basePath || "/",
  define: { "process.env.NEXT_TO_START_KEEP_TRAILING_SLASH": JSON.stringify(keepTrailingSlash) },
  server: { port: 3000, allowedHosts: (appConfig as { allowedDevOrigins?: string[] }).allowedDevOrigins ?? [] },
  resolve: {
    tsconfigPaths: true,
    // Workspace packages still import Next.js modules; these resolve to the app's support modules.
    alias: [
      ...turbopackAliases(),
${alias}
    ],
  },
  environments: {
    client: { define: { "process.env": "{}" } },
    ssr: { resolve: serverResolve, build: serverBuild },
    rsc: { resolve: serverResolve, build: ${rscRequestEntry ? `{ rolldownOptions: { ...serverBuild.rolldownOptions, input: { ${JSON.stringify(RSC_REQUEST_ENTRY)}: fileURLToPath(new URL(${JSON.stringify(`./${rscRequestEntry}`)}, import.meta.url)) } } }` : "serverBuild"} },
  },
  // webpack only warns when a package imports a name its dependency doesn't export (peer version
  // mismatches); Rolldown fails the build. Shimmed names are undefined, as they were under Next.js.
  // vite dev's dependency optimizer bundles with Rolldown too, and its failure stops the dev server.
  build: { rolldownOptions: { shimMissingExports: true } },
  optimizeDeps: { rolldownOptions: { shimMissingExports: true, plugins: [optionalRequiresInDeps()] } },
  // A plugin package may resolve another installed copy of Vite (a monorepo's lockfile can keep one per
  // minor), and its types then don't match this one's.
  plugins: [
    ${plugins.join(",\n    ")},
  ] as unknown as PluginOption[],
});
`;
  return facts.configFunction ? phaseFromViteCommand(text) : text;
}

/**
 * vite.config.ts for a next.config function of the phase: Next.js calls it with the phase of the
 * command it runs, and only Vite's config callback knows that command. The config becomes that
 * callback; it records the phase, then imports app.config.ts (which calls the function with it),
 * then does what the module did. Works on the text viteConfigText writes: its imports end at the
 * first blank line, its one export is the last statement.
 */
function phaseFromViteCommand(text: string): string {
  const appConfigImport = 'import appConfig from "./app.config";\n';
  const importsEnd = text.indexOf("\n\n", text.indexOf('import "./src/start/load-env";'));
  const exportAt = text.lastIndexOf("export default defineConfig({");
  if (!text.includes(appConfigImport) || importsEnd < 0 || exportAt < importsEnd)
    throw new Error("vite.config.ts: no app.config import or default export to wrap in Vite's config callback");
  const imports = text.slice(0, importsEnd).replace(appConfigImport, "");
  const body = text.slice(importsEnd + 2, exportAt).trimEnd();
  const config = text.slice(exportAt + "export default defineConfig(".length).replace(/\);\n?$/, "");
  return `${imports}
import { phaseOfViteCommand, setPhase } from "./${STAND_INS_DIR}/next/constants";

// next.config exported a function of the phase. Next.js calls it with PHASE_PRODUCTION_BUILD in \`next build\` and
// PHASE_DEVELOPMENT_SERVER in \`next dev\`; Vite's command says which this is, so the phase is recorded before
// app.config.ts, which calls the function, is imported.
export default defineConfig(async ({ command, isPreview }) => {
setPhase(phaseOfViteCommand(command, isPreview));
const { default: appConfig } = await import("./app.config");

${body}

return ${config.trimEnd()};
});
`;
}

/** Inferred runtime files per directory a build copies before it stops and asks for review. */
const RUNTIME_FILES_PER_DIRECTORY = 256;
/**
 * The largest directory the limit is raised for: doubled, it stays within the build's hard total of 5,000 files.
 * A directory past it keeps the default, so the build stops on it and the flag says so.
 */
const RUNTIME_FILES_RAISE_CAP = 2_500;

/**
 * The per-directory limit vite.config starts with: the default, or, when a directory the app reads
 * already holds more matching files (a blog's posts), twice the largest such directory, so the app
 * builds as it does on Next.js and the limit still catches a directory that grows past what was reviewed.
 */
function runtimeFilesLimit(reads: readonly FromStep<RuntimeAssetRead>[]): { limit: number; largest?: { key: string; files: number; module: string }; capped?: boolean } {
  const matched = new Map<string, Set<string>>();
  for (const read of reads) {
    const key = read.packageDirectory ?? read.directory ?? read.file;
    if (!key) continue;
    const files = matched.get(key) ?? new Set<string>();
    for (const file of read.files) files.add(file);
    matched.set(key, files);
  }
  let largest: { key: string; files: number; module: string } | undefined;
  for (const [key, files] of matched) if (files.size > (largest?.files ?? RUNTIME_FILES_PER_DIRECTORY)) {
    const module = reads.find((read) => (read.packageDirectory ?? read.directory ?? read.file) === key)?.module ?? "";
    largest = { key, files: files.size, module };
  }
  if (!largest) return { limit: RUNTIME_FILES_PER_DIRECTORY };
  if (largest.files > RUNTIME_FILES_RAISE_CAP) return { limit: RUNTIME_FILES_PER_DIRECTORY, largest, capped: true };
  return { limit: Math.ceil((largest.files * 2) / RUNTIME_FILES_PER_DIRECTORY) * RUNTIME_FILES_PER_DIRECTORY, largest };
}

/** The flag for a per-directory limit the migration raised, or couldn't. */
function runtimeFilesLimitFlags(reads: readonly FromStep<RuntimeAssetRead>[], viteConfig: string): Flag[] {
  const { limit, largest, capped } = runtimeFilesLimit(reads);
  if (!largest) return [];
  return [{
    file: viteConfig,
    why: capped
      ? `runtime files: ${largest.key}/ holds ${largest.files} matching files, more than the ${RUNTIME_FILES_RAISE_CAP} the migration raises runtimeFiles.maxFilesPerDirectory for, so it stays ${RUNTIME_FILES_PER_DIRECTORY} and vite build stops on that directory. Review what the server reads there (${largest.module}) and set the limit, or ship the files another way`
      : `runtime files: ${largest.key}/ holds ${largest.files} matching files, over the default of ${RUNTIME_FILES_PER_DIRECTORY} per directory, so runtimeFiles.maxFilesPerDirectory is ${limit} (room to double). Review what ships (the build log's [runtime files] lines) and lower it if the directory shouldn't grow`,
  }];
}

function runtimeFileReadsText(reads: readonly FromStep<RuntimeAssetRead>[], workspaceDepth: number, traceRoutes: readonly string[]): string {
  const { limit, largest, capped } = runtimeFilesLimit(reads);
  const raised = largest && capped
    ? `// ${largest.key}/ held ${largest.files} matching files at migration, more than the ${RUNTIME_FILES_RAISE_CAP} the migration raises the limit for:
// the build stops on it until it's reviewed (flagged).
`
    : largest
    ? `// ${largest.key}/ held ${largest.files} matching files at migration, over the default of ${RUNTIME_FILES_PER_DIRECTORY} per directory: the limit
// leaves room for it to double (flagged). The [runtime files] lines of the build log list what ships; review them.
`
    : "";
  return `// Select server inputs at build time, not at migration time.
// Only raise the inference limit after reviewing the directory. Use include for intentional extra data.
${raised}const runtimeFiles = { maxFilesPerDirectory: ${limit}, include: [] as string[], onLimit: "error" as "error" | "warn" };
type RuntimeRead = { module: string; call: string; argument: string; file?: string; directory?: string; extension?: string;
  glob?: "cwd" | "pattern"; listing?: string; moduleRelative?: boolean; packagePrefix?: string; packageDirectory?: string; require?: boolean };
const runtimeReads: RuntimeRead[] = ${JSON.stringify(reads.map(({ files: _preview, ...read }) => read))};
const traceRoutes: string[] = ${JSON.stringify([...new Set(traceRoutes)])};
type RuntimeCopy = { from: string; to: string; bytes: number };
const runtimeBudget = { files: 5000, bytes: 50_000_000 };
const inferContentExtension = /\\.(?:mdx?|html|[ct]sv|txt|json|ya?ml|xml)$/i;
const withinRuntimeRoot = (root: string, path: string) => {
  const rel = nodePath.relative(root, path);
  return rel !== ".." && !rel.startsWith(".." + nodePath.sep) && !nodePath.isAbsolute(rel);
};
const runtimeSegments = (path: string) => path.split(nodePath.sep);
const forbiddenRuntimePath = (path: string) => ${FORBIDDEN_RUNTIME_PATH}.test(runtimeSegments(path).join("/"));
let runtimePlan: ReturnType<typeof planRuntimeFiles> | undefined;
function planRuntimeFiles() {
  const appDir = realpathSync(fileURLToPath(new URL(".", import.meta.url)));
  const workspace = nodePath.resolve(appDir, ${JSON.stringify("../".repeat(workspaceDepth) || ".")});
  const req = buildRequire(import.meta.url);
  const matchGlob = req("picomatch") as (patterns: string | string[], options: { dot: boolean; contains?: boolean }) => (path: string) => boolean;
  const ignore = req("ignore") as () => { add(text: string): void; test(path: string): { ignored: boolean; unignored: boolean } };
  // The application workspace can be nested inside the actual repository.
  let ignoreRoot = workspace;
  while (!existsSync(nodePath.join(ignoreRoot, ".git"))) {
    const parent = nodePath.dirname(ignoreRoot);
    if (parent === ignoreRoot) break;
    ignoreRoot = parent;
  }
  let useGit = existsSync(nodePath.join(ignoreRoot, ".git"));
  const rules = new Map<string, ReturnType<typeof ignore>>();
  const ignoredByFiles = (from: string) => {
    const parts = runtimeSegments(nodePath.relative(ignoreRoot, from));
    // A negation can't unignore an entry beneath an ignored directory.
    const inherited: { root: string; matcher: ReturnType<typeof ignore> }[] = [];
    for (let index = 0; index < parts.length; index++) {
      const dir = nodePath.join(ignoreRoot, ...parts.slice(0, index));
      let matcher = rules.get(dir);
      if (!matcher) {
        matcher = ignore();
        const file = nodePath.join(dir, ".gitignore");
        if (existsSync(file) && realpathSync(file) === file && statSync(file).isFile()) matcher.add(readFileSync(file, "utf8"));
        rules.set(dir, matcher);
      }
      inherited.push({ root: dir, matcher });
      const path = nodePath.join(dir, parts[index] ?? "");
      let ignored = false;
      for (const rule of inherited) {
        const result = rule.matcher.test(nodePath.relative(rule.root, path).split(nodePath.sep).join("/") + (index < parts.length - 1 ? "/" : ""));
        if (result.ignored || result.unignored) ignored = result.ignored;
      }
      if (ignored) return true;
    }
    return false;
  };
  const ignoredPaths = (paths: string[]) => {
    if (!paths.length) return new Set<string>();
    if (!useGit) return new Set(paths.filter(ignoredByFiles));
    // --no-index also tests paths tracked before being ignored; this keeps the
    // result consistent with the Docker build stage, which has no index.
    // Prefix ./ so names starting with : are not interpreted as pathspec magic.
    const relative = paths.map(path => "./" + nodePath.relative(ignoreRoot, path).split(nodePath.sep).join("/"));
    const result = spawnSync("git", ["check-ignore", "--no-index", "-z", "--stdin"], {
      cwd: ignoreRoot, encoding: "utf8", input: relative.join("\\0") + "\\0", maxBuffer: 16 * 1024 * 1024,
    });
    if (result.error || (result.status !== 0 && result.status !== 1)) {
      useGit = false;
      console.warn("[runtime files] git check-ignore failed (" + (result.error?.message ?? result.stderr.trim()) +
        "); using .gitignore files only");
      return new Set(paths.filter(ignoredByFiles));
    }
    return new Set(result.stdout.split("\\0").filter(Boolean).map(path => nodePath.join(ignoreRoot, path)));
  };
  const copies = new Map<string, RuntimeCopy>();
  let total = 0;
  const overLimit = (message: string) => {
    const details = "[runtime files] not copied " + message +
      '; set runtimeFiles.onLimit: "warn" in vite.config to build without this group';
    if (runtimeFiles.onLimit !== "warn") throw new Error(details);
    console.warn(details);
    return false;
  };
  const entry = (from: string, to: string, explicit = false): RuntimeCopy | undefined => {
    if (!withinRuntimeRoot(workspace, from) || forbiddenRuntimePath(nodePath.relative(workspace, from))) return;
    try {
      const resolved = realpathSync(from);
      if (!withinRuntimeRoot(workspace, resolved) || forbiddenRuntimePath(nodePath.relative(workspace, resolved))) return;
      if (!explicit && (from !== resolved || runtimeSegments(nodePath.relative(workspace, resolved)).some(part =>
          part.startsWith(".") || ["node_modules", "dist", "build", "coverage"].includes(part)))) return;
      const stat = statSync(resolved);
      if (stat.isFile()) return { from: resolved, to, bytes: stat.size };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return undefined;
  };
  const add = (label: string, entries: Iterable<RuntimeCopy>, inferred = false) => {
    const group = new Map<string, RuntimeCopy>();
    for (const item of entries) group.set(item.to, item);
    const bytes = [...group.values()].reduce((sum, item) => sum + item.bytes, 0);
    const newFiles = [...group.values()].filter(item => !copies.has(item.to));
    const newBytes = newFiles.reduce((sum, item) => sum + item.bytes, 0);
    const directoryLimit = Math.max(0, Math.min(runtimeFiles.maxFilesPerDirectory, runtimeBudget.files));
    const description = label + ": " + group.size + " files, " + bytes + " bytes";
    if (group.size > runtimeBudget.files || bytes > runtimeBudget.bytes ||
        copies.size + newFiles.length > runtimeBudget.files || total + newBytes > runtimeBudget.bytes) {
      return overLimit(description + "; hard total limit is " + runtimeBudget.files + " files / " + runtimeBudget.bytes +
        " bytes (artifact would reach " + (copies.size + newFiles.length) + " files / " + (total + newBytes) + " bytes)");
    }
    if (inferred && newFiles.length > directoryLimit) {
      return overLimit(description + "; runtimeFiles.maxFilesPerDirectory is " + directoryLimit +
        " (review and raise it in vite.config or add an explicit include)");
    }
    if (!group.size) return false;
    for (const item of newFiles) copies.set(item.to, item);
    total += newBytes;
    console.log("[runtime files] " + label + ": " + group.size + " files, " + bytes + " bytes");
    return true;
  };
  const trace = appConfig as { outputFileTracingRoot?: string; outputFileTracingIncludes?: Record<string, string[]>; outputFileTracingExcludes?: Record<string, string[]> };
  const traceRoot = trace.outputFileTracingRoot ? nodePath.resolve(appDir, trace.outputFileTracingRoot) : workspace;
  const explicit = new Map<string, RuntimeCopy>();
  const keys = (table: Record<string, string[]> | undefined, route: string) => Object.entries(table ?? {})
    .flatMap(([key, patterns]) => Array.isArray(patterns) && matchGlob(key, { dot: true, contains: true })(route)
      ? patterns.filter(pattern => typeof pattern === "string") : []);
  const byPattern = new Map<string, RuntimeCopy[]>();
  const traceGlob = (pattern: string) => {
    const absolute = nodePath.resolve(appDir, pattern);
    const relative = nodePath.relative(workspace, absolute);
    const parts = runtimeSegments(relative);
    const magic = (part: string) => /[*?[\\]{}()!]/.test(part);
    const firstMagic = parts.findIndex(magic);
    const anchor = nodePath.join(workspace, ...parts.slice(0, firstMagic === -1 ? parts.length : firstMagic));
    // Allow specifically named dependencies (including pnpm store entries), never node_modules/**.
    const namedModules = parts.flatMap((part, i) => part === "node_modules" ? [i] : []);
    const namesDependency = (i: number) => {
      const next = parts[i + 1] ?? "";
      if (next === ".pnpm") return /^[\\w@+-]+.*?@/.test(parts[i + 2] ?? "") && !magic((parts[i + 2] ?? "").split("@").slice(0, -1).join("@"));
      const name = next.startsWith("@") ? parts[i + 2] : next;
      return name !== undefined && name !== "" && !magic(next) && !magic(name);
    };
    if (nodePath.isAbsolute(pattern) || !withinRuntimeRoot(workspace, absolute) || !withinRuntimeRoot(workspace, traceRoot) ||
        !withinRuntimeRoot(traceRoot, anchor) || forbiddenRuntimePath(relative) ||
        /(?:^|\\/)\\.\\.(?:\\/|$)/.test(pattern.slice(pattern.search(/[*?[\\]{}()!]/) < 0 ? pattern.length : pattern.search(/[*?[\\]{}()!]/))) ||
        !namedModules.every(namesDependency)) {
      console.warn("[runtime files] refused trace include " + pattern);
      return [];
    }
    if (existsSync(anchor) && !withinRuntimeRoot(traceRoot, realpathSync(anchor))) {
      console.warn("[runtime files] refused trace include symlink " + pattern);
      return [];
    }
    // Literal paths can opt into a hidden file, but a glob cannot, even with a literal
    // dot segment. Keep the explicitly named pnpm store directory for Next's dependency traces.
    const hiddenGlobMatch = (path: string) => firstMagic !== -1 && runtimeSegments(path).some((part, i) =>
      part.startsWith(".") && !(part === ".pnpm" && i < firstMagic && namedModules.includes(i - 1) && parts[i] === part));
    const candidates = firstMagic === -1 ? (existsSync(absolute) ? [relative] : []) :
      globSync(relative, { cwd: workspace, dot: true, followSymbolicLinks: false });
    return candidates.flatMap(path => {
      const refuse = (why: string) => {
        console.warn("[runtime files] refused trace match " + JSON.stringify(path) + " (" + why + "; include " + JSON.stringify(pattern) + ")");
        return [];
      };
      if (forbiddenRuntimePath(path)) return refuse("credential or protected path");
      if (hiddenGlobMatch(path)) return refuse("hidden path requires an exact include");
      if (runtimeSegments(path).filter(part => part === "node_modules").length > namedModules.length) return refuse("unnamed dependency");
      const from = nodePath.join(workspace, path);
      const resolved = realpathSync(from);
      if (!withinRuntimeRoot(traceRoot, resolved)) return refuse("symlink outside trace root");
      const target = nodePath.relative(workspace, resolved);
      if (forbiddenRuntimePath(target) || (from !== resolved &&
          // Named dependency symlinks may resolve into the internal pnpm store.
          !runtimeSegments(target).every((part, i, segments) => !part.startsWith(".") ||
            (part === ".pnpm" && segments[i - 1] === "node_modules" && namedModules.length > 0))))
        return refuse("protected symlink target");
      const dest = withinRuntimeRoot(appDir, from) ? nodePath.relative(appDir, from) : nodePath.join(".workspace", path);
      const item = entry(from, dest, true);
      return item ? [item] : [];
    });
  };
  const excluded = (patterns: string[], from: string) => patterns.length > 0 &&
    matchGlob(patterns.map(pattern => nodePath.resolve(appDir, pattern)), { dot: true, contains: true })(from);
  const routeExcludes = traceRoutes.map(route => keys(trace.outputFileTracingExcludes, route));
  for (const pattern of runtimeFiles.include) {
    for (const item of traceGlob(pattern)) explicit.set(item.to, item);
  }
  for (const [i, route] of traceRoutes.entries()) {
    for (const pattern of keys(trace.outputFileTracingIncludes, route)) {
      let items = byPattern.get(pattern);
      if (!items) byPattern.set(pattern, (items = traceGlob(pattern)));
      for (const item of items) {
        // Use the logical path here, not the real target of an explicitly allowed symlink.
        const path = item.to.startsWith(".workspace/") ? nodePath.join(workspace, item.to.slice(11)) : nodePath.join(appDir, item.to);
        if (!excluded(routeExcludes[i] ?? [], path)) explicit.set(item.to, item);
      }
    }
  }
  add("Next trace includes (union across routes, after excludes)", explicit.values());
  const groups = new Map<string, RuntimeRead[]>();
  for (const read of runtimeReads) {
    const key = read.packageDirectory ?? read.directory ?? read.file;
    if (!key) continue;
    const group = groups.get(key) ?? [];
    group.push(read);
    groups.set(key, group);
  }
  const active = new Set<RuntimeRead>();
  const cwdDirs = new Set<string>();
  const packageMembers = new Map<string, string[]>();
  const listDirectory = (root: string, path: string) => {
    const absolute = nodePath.join(root, path);
    if (!withinRuntimeRoot(root, absolute) || !existsSync(absolute) || realpathSync(absolute) !== absolute ||
        !statSync(absolute).isDirectory()) return [];
    return globSync(path + "/**/*", {
      cwd: root,
      followSymbolicLinks: false,
      ignore: ["**/node_modules/**", "**/.git/**", "**/.next/**", "**/.output/**", "**/dist/**", "**/build/**", "**/coverage/**"],
    });
  };
  for (const [key, group] of groups) {
    const first = group[0];
    if (!first) continue;
    const pkg = Boolean(first.packageDirectory);
    const root = pkg ? workspace : appDir;
    const paths = first.file ? [key] : listDirectory(root, key);
    const candidates = paths.flatMap(path => {
      const from = nodePath.join(root, path);
      const to = pkg ? nodePath.join(".packages", path) : path;
      if (!copies.has(to) && (!inferContentExtension.test(path) || !group.some(read => !read.extension || path.endsWith("." + read.extension)))) return [];
      const item = copies.get(to) ?? entry(from, to);
      if (!item || (routeExcludes.length && routeExcludes.every(patterns => excluded(patterns, from)))) return [];
      return [item];
    });
    const ignored = ignoredPaths(candidates.filter(item => !copies.has(item.to)).map(item => item.from));
    const entries = candidates.filter(item => copies.has(item.to) || !ignored.has(item.from));
    if (!add(key, entries, true)) continue;
    if (pkg) packageMembers.set(key, entries.map(item => item.to.slice(".packages/".length)));
    for (const read of group) {
      active.add(read);
      if (read.directory && !read.moduleRelative) cwdDirs.add(read.directory);
    }
  }
  console.log("[runtime files] total: " + copies.size + " files, " + total + " bytes");
  const json = [...copies.keys()].filter(path => /\\.json$/i.test(path));
  if (json.length) console.warn("[runtime files] review JSON being shipped: " + json.join(", "));
  return { copies, active, cwdDirs, appDir, packageMembers };
}
function copyRuntimeFiles(output: string) {
  const { copies } = runtimePlan ??= planRuntimeFiles();
  const root = nodePath.join(realpathSync(output), "runtime-files");
  mkdirSync(root, { recursive: true });
  if (realpathSync(root) !== root) throw new Error("Refusing a symlinked runtime-files destination");
  writeFileSync(nodePath.join(root, ".next-to-start-runtime"), "", { flag: "wx" });
  for (const copy of copies.values()) {
    const to = nodePath.join(root, copy.to);
    mkdirSync(nodePath.dirname(to), { recursive: true });
    if (realpathSync(nodePath.dirname(to)) !== nodePath.dirname(to) || existsSync(to))
      throw new Error("Refusing an existing or symlinked runtime file destination: " + to);
    if (realpathSync(copy.from) !== copy.from || statSync(copy.from).size > copy.bytes)
      throw new Error("Runtime input changed during build; rebuild to recheck its path and size: " + copy.from);
    copyFileSync(copy.from, to, fsConstants.COPYFILE_EXCL);
    console.log("[runtime files] copied " + copy.to);
  }
}
function runtimeFileReads(): Plugin {
  const helper = "virtual:next-to-start/runtime-files";
  return {
    name: "next-to-start:runtime-file-reads",
    apply: "build",
    enforce: "pre",
    applyToEnvironment: (environment) => environment.config.consumer === "server",
    buildStart() { runtimePlan ??= planRuntimeFiles(); },
    resolveId(id) { return id === helper ? "\\0" + helper : null; },
    load(id) { return id === "\\0" + helper ? runtimeFileHelpers() : null; },
    transform(code, id) {
      const file = id.split("?")[0] ?? id;
      const reads = runtimeReads.filter(read => fileURLToPath(new URL(read.module, import.meta.url)) === file);
      if (!reads.length) return null;
      const { active, cwdDirs, appDir, packageMembers } = runtimePlan ??= planRuntimeFiles();
      const planned = reads.filter(read => active.has(read) || (read.glob === "cwd" && !read.directory && cwdDirs.size));
      if (!planned.length) return null;
      // Each read is found by its syntax: the module may have been reformatted since the migration read it.
      const parse = this.parse.bind(this) as SyntaxParse;
      const found = syntaxMatches(parse, code, file, planned.map(read => read.call));
      const edits: SyntaxEdit[] = [];
      planned.forEach((read, i) => {
        const matches = found[i] ?? [];
        if (!matches.length)
          this.error("[runtime files] " + read.module + " no longer has the read " + read.call + " (compared by syntax, not layout): update or remove it in runtimeReads in vite.config.ts");
        const argument = read.listing ? -1 : syntaxArgumentIndex(parse, read.call, read.argument, file);
        if (!read.listing && argument < 0)
          this.error("[runtime files] " + read.argument + " isn't an argument of " + read.call + " in runtimeReads in vite.config.ts");
        for (const node of matches) {
          const text = code.slice(node.start, node.end);
          const arg = argument >= 0 ? syntaxArguments(node)[argument] : undefined;
          const argText = arg ? code.slice(arg.start, arg.end) : "";
          let replacement: string;
          if (read.packagePrefix && read.packageDirectory) {
            const packageDirectory = read.packageDirectory;
            const lookup = Object.fromEntries((packageMembers.get(packageDirectory) ?? []).map(path =>
              [read.packagePrefix + path.slice(packageDirectory.length + 1), nodePath.join(".packages", path)]));
            replacement = "__nextToStartLoadPackage(" + argText + ", " + JSON.stringify(lookup) + ", " + Boolean(read.require) + ")";
          } else {
            const base = read.moduleRelative ? JSON.stringify(appDir) : "process.cwd()";
            const liveModule = read.moduleRelative ? JSON.stringify(file) : "null";
            if (read.listing) {
              const callee = node.callee as SyntaxNode;
              const open = code.indexOf("(", callee.end);
              const dirs = read.glob === "cwd" && !read.moduleRelative ? [...cwdDirs] : [read.file ?? read.directory];
              const params = [read.listing, read.glob ?? null, dirs].map(value => JSON.stringify(value)).join(", ");
              replacement = "__nextToStartListing(" + params + ", " + base + ", " + liveModule +
                ", " + code.slice(open + 1, node.end);
            } else {
              const path = "__nextToStartContentPath(" + argText + ", " + JSON.stringify(read.file ?? read.directory) +
                ", " + base + ", " + liveModule + ")";
              if (!arg) this.error("[runtime files] " + read.call + " in " + read.module + " has no argument " + read.argument + " (compared by syntax): update or remove it in runtimeReads in vite.config.ts");
              replacement = text.slice(0, arg.start - node.start) + path + text.slice(arg.end - node.start);
            }
          }
          edits.push({ start: node.start, end: node.end, text: replacement });
        }
      });
      if (!edits.length) return null;
      // Keep directives at the top. Module-scope and function-scope reads both use this resolver.
      return applySyntaxEdits(code, edits) + "\\nimport { __nextToStartContentPath, __nextToStartListing, __nextToStartLoadPackage } from " +
        JSON.stringify(helper) + ";";
    },
  };
}

function runtimeFileHelpers() {
  return \`import * as __nextToStartContentPaths from "node:path";
import * as __nextToStartFs from "node:fs";
import * as __nextToStartFsPromises from "node:fs/promises";
import { createRequire as __nextToStartCreateRequire } from "node:module";
import { fileURLToPath as __nextToStartFilePath, pathToFileURL as __nextToStartFileUrl } from "node:url";
let __nextToStartRuntimeRoot;
function __nextToStartRuntimeFile(path) {
  if (!__nextToStartRuntimeRoot) {
    // Bracket access leaves this URL alone in the source-module URL compatibility transform.
    for (let dir = __nextToStartContentPaths.dirname(__nextToStartFilePath(import.meta["url"]));;) {
      const root = __nextToStartContentPaths.join(dir, "runtime-files");
      if (__nextToStartFs.existsSync(__nextToStartContentPaths.join(root, ".next-to-start-runtime"))) {
        __nextToStartRuntimeRoot = root;
        break;
      }
      const parent = __nextToStartContentPaths.dirname(dir);
      if (parent === dir) throw new Error("Missing built runtime-files directory");
      dir = parent;
    }
  }
  return __nextToStartContentPaths.join(__nextToStartRuntimeRoot, path);
}
function __nextToStartRelative(path, base) {
  if (path instanceof URL) path = __nextToStartFilePath(path);
  return __nextToStartContentPaths.relative(base, __nextToStartContentPaths.resolve(base, path));
}
function __nextToStartUnder(relative, directory) {
  return relative === directory || relative.startsWith(directory + __nextToStartContentPaths.sep);
}
function __nextToStartCanReadLive(module) {
  return module === null || __nextToStartFs.existsSync(module);
}
function __nextToStartSelectPath(path, relative, module) {
  if (__nextToStartCanReadLive(module) && __nextToStartFs.existsSync(path)) return path;
  const copied = __nextToStartRuntimeFile(relative);
  return __nextToStartFs.existsSync(copied) ? copied : path;
}
export function __nextToStartContentPath(path, directory, base, module) {
  if (typeof path !== "string" && !(path instanceof URL)) return path;
  const relative = __nextToStartRelative(path, base);
  return __nextToStartUnder(relative, directory) ? __nextToStartSelectPath(path, relative, module) : path;
}
const __nextToStartSortNames = ([a], [b]) => a < b ? -1 : a > b ? 1 : 0;
function __nextToStartMissing(error) {
  return error?.code === "ENOENT";
}
function __nextToStartKey(root, entry) {
  if (typeof entry === "string") return __nextToStartContentPaths.normalize(entry);
  return __nextToStartContentPaths.join(
    __nextToStartContentPaths.relative(root, entry.parentPath), entry.name.toString());
}
function __nextToStartMerge(live, copy, liveRoot, copyRoot) {
  const entries = new Map();
  const blocked = new Set();
  for (const entry of live) {
    const key = __nextToStartKey(liveRoot, entry);
    entries.set(key, entry);
    if (typeof entry !== "string" && !entry.isDirectory()) blocked.add(key);
  }
  for (const entry of copy) {
    const key = __nextToStartKey(copyRoot, entry);
    if (entries.has(key)) continue;
    let parent = __nextToStartContentPaths.dirname(key);
    while (parent !== "." && !blocked.has(parent)) {
      const next = __nextToStartContentPaths.dirname(parent);
      if (next === parent) break;
      parent = next;
    }
    if (!blocked.has(parent)) entries.set(key, entry);
  }
  return [...entries].sort(__nextToStartSortNames);
}
function __nextToStartEntry([, entry]) {
  // Older Node exposed this as path; parentPath is the native name on current Node.
  if (typeof entry !== "string" && !("path" in entry))
    Object.defineProperty(entry, "path", { configurable: true, get() { return this.parentPath; } });
  return entry;
}
// A merged opendir has no single OS handle. Keep the Dir read/close and async iteration
// contracts, retaining the real parentPath/path on each Dirent for direct filesystem reads.
function __nextToStartMergedDir(path, entries) {
  let cursor = 0, closed = false;
  const check = () => {
    if (closed) throw Object.assign(new Error("Directory handle was closed"), { code: "ERR_DIR_CLOSED" });
  };
  const readSync = () => { check(); return entries[cursor++] ?? null; };
  const closeSync = () => { check(); closed = true; };
  const callbackOrPromise = (action, callback) => {
    const pending = Promise.resolve().then(action);
    if (callback === undefined) return pending;
    pending.then(value => callback(null, value), error => callback(error));
  };
  return {
    path, readSync, closeSync,
    read: callback => callbackOrPromise(readSync, callback),
    close: callback => callbackOrPromise(closeSync, callback),
    async *[Symbol.asyncIterator]() {
      try { for (let entry; (entry = readSync()) !== null;) yield entry; }
      finally { if (!closed) closeSync(); }
    },
  };
}
export function __nextToStartListing(operation, glob, dirs, base, module, ...args) {
  const slash = operation.lastIndexOf("/");
  const method = operation.slice(slash + 1);
  const promise = operation.startsWith("fs/promises/");
  const sync = method.endsWith("Sync");
  const callback = !promise && !sync ? args.at(-1) : null;
  const native = (promise ? __nextToStartFsPromises : __nextToStartFs)[method];
  if (!promise && !sync && typeof callback !== "function") return native(...args);
  const input = args[0];
  const options = args[1] === callback ? undefined : args[1];
  const root = glob === "pattern" ? base : glob ? options?.cwd : input;
  if (typeof root !== "string" && !(root instanceof URL)) return native(...args);
  const relative = __nextToStartRelative(root, base);
  if (glob !== "pattern" && !dirs.some(dir => __nextToStartUnder(relative, dir))) return native(...args);
  const copyRoot = __nextToStartRuntimeFile(relative);
  const liveRoot = __nextToStartContentPaths.resolve(base, root instanceof URL ? __nextToStartFilePath(root) : root);
  const useLive = __nextToStartCanReadLive(module);
  const supplied = typeof options === "string" ? { encoding: options } : options;
  if (glob) {
    if (!__nextToStartFs.existsSync(glob === "pattern" ? __nextToStartRuntimeFile(dirs[0]) : copyRoot)) return native(...args);
    const globOptions = cwd => ({ ...supplied, cwd });
    const combine = (live, copy) => __nextToStartMerge(live, copy, liveRoot, copyRoot).map(__nextToStartEntry);
    if (sync) return combine(useLive ? native(input, globOptions(liveRoot)) : [], native(input, globOptions(copyRoot)));
    const list = async function* () {
      const run = cwd => Array.fromAsync(__nextToStartFsPromises.glob(input, globOptions(cwd)));
      const [live, copy] = await Promise.all([useLive ? run(liveRoot) : [], run(copyRoot)]);
      yield* combine(live, copy);
    };
    if (promise) return list();
    Array.fromAsync(list()).then(entries => callback(null, entries), error => callback(error));
    return;
  }
  if (!__nextToStartFs.existsSync(copyRoot)) return native(...args);
  const open = method.startsWith("opendir");
  const dirOptions = { ...supplied, withFileTypes: true };
  function combine(live, copy) {
    const merged = __nextToStartMerge(live, copy, liveRoot, copyRoot);
    if (open) return __nextToStartMergedDir(root instanceof URL ? __nextToStartFilePath(root) : root, merged.map(__nextToStartEntry));
    if (supplied?.withFileTypes) return merged.map(__nextToStartEntry);
    return merged.map(([key, entry]) => supplied?.encoding === "buffer"
      ? dirOptions.recursive ? Buffer.from(key) : entry.name
      : key);
  }
  const missing = error => { if (__nextToStartMissing(error)) return []; throw error; };
  if (sync) {
    let live = [];
    if (useLive) {
      try { live = __nextToStartFs.readdirSync(liveRoot, dirOptions); }
      catch (error) { live = missing(error); }
    }
    return combine(live, __nextToStartFs.readdirSync(copyRoot, dirOptions));
  }
  const pending = Promise.all([
    useLive ? __nextToStartFsPromises.readdir(liveRoot, dirOptions).catch(missing) : [],
    __nextToStartFsPromises.readdir(copyRoot, dirOptions),
  ]).then(([live, copy]) => combine(live, copy));
  if (promise) return pending;
  pending.then(entries => callback(null, entries), error => callback(error));
}
export function __nextToStartLoadPackage(request, files, sync) {
  if (!Object.hasOwn(files, request)) {
    if (!sync) return import(request);
    return __nextToStartCreateRequire(import.meta["url"])(request);
  }
  const path = __nextToStartRuntimeFile(files[request]);
  if (sync) return __nextToStartCreateRequire(path)(path);
  const url = __nextToStartFileUrl(path).href;
  return path.endsWith(".json") ? import(url, { with: { type: "json" } }) : import(url);
}\`;
}

`;
}

/**
 * Emitted with the plugins that rewrite reads the migration planned (inlined assets, runtime files): they
 * find each read by its syntax, so the app's formatter (quotes, spacing, line breaks, trailing commas,
 * redundant parentheses) can't hide it.
 */
const SYNTAX_MATCHES = String.raw`
// Reads the migration planned, found by their syntax rather than their text: the app's formatter may have
// changed a module's quotes, spacing, line breaks or parentheses since the migration read it.
type SyntaxNode = { type: string; start: number; end: number; arguments?: unknown; source?: unknown; callee?: unknown; expression?: unknown; [key: string]: unknown };
type SyntaxParse = (code: string, options: { lang: "js" | "jsx" | "ts" | "tsx" }) => unknown;
type SyntaxEdit = { start: number; end: number; text: string };
// Next.js compiles JSX in .js and .mjs modules too, so every JavaScript module is read as JSX.
const syntaxLang = (file: string) => (/\.[cm]?tsx$/.test(file) ? "tsx" : /\.[cm]?ts$/.test(file) ? "ts" : "jsx");
// import(...) is an ImportExpression in ESTree: its argument is source, not arguments.
const syntaxArguments = (node: SyntaxNode): SyntaxNode[] =>
  node.type === "ImportExpression" ? [node.source as SyntaxNode] : ((node.arguments as SyntaxNode[] | undefined) ?? []);
const unparenthesized = (node: SyntaxNode): SyntaxNode =>
  node.type === "ParenthesizedExpression" ? unparenthesized(node.expression as SyntaxNode) : node;
function syntaxKey(node: SyntaxNode): string {
  return JSON.stringify(unparenthesized(node), (key, value) => {
    if (key === "start" || key === "end" || key === "range" || key === "loc" || key === "raw" || key === "extra") return undefined;
    if (typeof value === "bigint") return String(value) + "n";
    return value && typeof value === "object" && (value as SyntaxNode).type === "ParenthesizedExpression" ? unparenthesized(value as SyntaxNode) : value;
  });
}
function syntaxExpression(parse: SyntaxParse, snippet: string, file: string): SyntaxNode | null {
  try {
    const body = (parse(snippet, { lang: syntaxLang(file) }) as { body?: SyntaxNode[] }).body ?? [];
    const only = body.length === 1 ? body[0] : undefined;
    return only?.type === "ExpressionStatement" ? unparenthesized(only.expression as SyntaxNode) : null;
  } catch {
    return null;
  }
}
/** For each snippet, the nodes of the module that are the same expression. */
function syntaxMatches(parse: SyntaxParse, code: string, file: string, snippets: readonly string[]): SyntaxNode[][] {
  const wanted = snippets.map((snippet) => {
    const node = syntaxExpression(parse, snippet, file);
    return node ? { type: node.type, key: syntaxKey(node) } : null;
  });
  const found = snippets.map((): SyntaxNode[] => []);
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    const n = node as SyntaxNode;
    if (typeof n.type === "string")
      wanted.forEach((want, i) => {
        if (want && n.type === want.type && syntaxKey(n) === want.key) found[i]?.push(n);
      });
    for (const key of Object.keys(n)) if (key !== "parent") visit(n[key]);
  };
  visit(parse(code, { lang: syntaxLang(file) }));
  return found;
}
/** Which argument of the call (snippet) is the expression (argument), or -1. */
function syntaxArgumentIndex(parse: SyntaxParse, snippet: string, argument: string, file: string): number {
  const call = syntaxExpression(parse, snippet, file);
  const target = syntaxExpression(parse, argument, file);
  if (!call || !target) return -1;
  return syntaxArguments(call).findIndex((arg) => syntaxKey(arg) === syntaxKey(target));
}
function applySyntaxEdits(code: string, edits: SyntaxEdit[]): string {
  let out = code;
  let last = Infinity;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    if (edit.end > last) continue; // Inside a read already rewritten.
    out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
    last = edit.start;
  }
  return out;
}
`;

const inlineAssetReadsText = (
  reads: NonNullable<ViteConfigInput["inlinedReads"]>,
) => `// Next.js traced the fonts and images these modules read and shipped them with the server; Vite bundles the
// modules and leaves the files behind. The build puts each file's bytes where it was read; the source
// is unchanged, so a package other Next.js apps share keeps working there.
const inlinedReads = ${JSON.stringify(
  reads.map((r) => ({
    ...r,
    response: r.response ?? false,
    module: r.module.replace(/^(?!\.)/, "./"),
    file: r.file.replace(/^(?!\.)/, "./"),
  })),
  null,
  2,
)}.map((read) => ({
  ...read,
  module: fileURLToPath(new URL(read.module, import.meta.url)),
  file: fileURLToPath(new URL(read.file, import.meta.url)),
}));

function inlineAssetReads(): Plugin {
  return {
    name: "next-to-start:inline-asset-reads",
    enforce: "pre",
    applyToEnvironment: (environment) => environment.config.consumer === "server",
    transform(code, id) {
      const file = id.split("?")[0] ?? id;
      const reads = inlinedReads.filter((read) => read.module === file);
      if (!reads.length) return null;
      // Each read is found by its syntax: the module may have been reformatted since the migration read it.
      const found = syntaxMatches(this.parse.bind(this) as SyntaxParse, code, file, reads.map((read) => read.text));
      const edits: SyntaxEdit[] = [];
      reads.forEach((read, i) => {
        const matches = found[i] ?? [];
        if (!matches.length) this.error(\`\${read.module} no longer has \${read.text} (compared by syntax, not layout); update inlinedReads in vite.config.ts\`);
        this.addWatchFile(read.file);
        const bytes = \`Buffer.from(\${JSON.stringify(readFileSync(read.file).toString("base64"))}, "base64")\`;
        for (const node of matches)
          edits.push({ start: node.start, end: node.end, text: read.sync ? bytes : \`Promise.resolve(\${read.response ? \`new Response(\${bytes})\` : bytes})\` });
      });
      return applySyntaxEdits(code, edits);
    },
  };
}

`;

const JSX_IN_JS = `// Next.js compiles JSX in .js files; Vite only in .jsx and .tsx. The app's own .js modules that hold
// JSX are compiled before the other plugins see them.
function jsxInJs(): Plugin {
  return {
    name: "next-to-start:jsx-in-js",
    enforce: "pre",
    async transform(code, id) {
      const path = id.split("?")[0] ?? id;
      if (!/\\.[cm]?js$/.test(path) || path.includes("/node_modules/") || !/<\\/?[A-Za-z>]/.test(code)) return;
      const result = await transformWithOxc(code, path, { lang: "jsx", jsx: { runtime: "automatic" } });
      return { code: result.code, map: result.map };
    },
  };
}

`;

const WORKFLOW_ONCE = `// The Workflow SDK transform registers classes and isn't idempotent. Its Nitro module re-runs it on
// Vite's server output, so modules already transformed get a second registration, which throws at boot.
type TransformHook = (this: unknown, code: string, id: string) => unknown;
function transformOnce<P extends { name?: string; transform?: unknown }>(plugin: P): P {
  const transform = plugin.transform as TransformHook | undefined;
  if (plugin.name !== "workflow:transform" || typeof transform !== "function") return plugin;
  return { ...plugin, transform(this: unknown, code: string, id: string) { return code.includes("__wf_cls") ? null : transform.call(this, code, id); } };
}

function workflowOnce(): Plugin[] {
  return (workflow() as Plugin[]).map((plugin) => {
    // Typed here as far as this reads it; the Plugin type may declare nitro differently, or not at all.
    const nitroHooks = (plugin as unknown as { nitro?: { setup?: (nitro: { hooks: { hook: (name: string, fn: (...args: never[]) => void) => void } }) => unknown } }).nitro;
    if (!nitroHooks?.setup) return transformOnce(plugin);
    const setup = nitroHooks.setup;
    return {
      ...plugin,
      nitro: {
        ...nitroHooks,
        async setup(nitro: Parameters<typeof setup>[0]) {
          await setup(nitro);
          nitro.hooks.hook("rollup:before", (_nitro: unknown, config: { plugins: { name?: string }[] }) => {
            config.plugins = config.plugins.map(transformOnce);
          });
        },
      },
    } as Plugin;
  });
}

`;

/** resolve.alias entries for tsconfig paths (the first target of each), wildcard or exact. */
function pathAliases(paths: Readonly<Record<string, readonly string[]>>): string[] {
  const escape = (text: string) => text.replace(/[/.$^+?()[\]{}|\\]/g, "\\$&");
  const out: string[] = [];
  const prefix = (pattern: string) =>
    pattern.includes("*") ? pattern.indexOf("*") : 1e9;
  for (const [pattern, targets] of Object.entries(paths).sort(
    ([a], [b]) => prefix(b) - prefix(a),
  )) {
    const target = targets[0];
    // Vite's tsconfig resolver handles fallback arrays; a single static alias
    // would hide the later alternatives.
    if (!target || targets.length !== 1 || /^(?:\/|[a-z]:)/i.test(target)) continue;
    if (pattern.endsWith("/*") && target.endsWith("/*")) {
      const url = JSON.stringify(target.slice(0, -1).replace(/^(?!\.)/, "./"));
      out.push(
        `      { find: /^${escape(pattern.slice(0, -1))}(.*)$/, replacement: \`\${fileURLToPath(new URL(${url}, import.meta.url))}$1\` },`,
      );
    } else if (!pattern.includes("*")) {
      out.push(
        `      { find: /^${escape(pattern)}$/, replacement: fileURLToPath(new URL(${JSON.stringify(target.replace(/^(?!\.)/, "./"))}, import.meta.url)) },`,
      );
    }
  }
  return out;
}

const staticProxyEntryText = `// @ts-ignore Nitro's virtual public asset inventory is generated by the build.
import inventory from "#nitro/virtual/public-assets-data";
import { pipeline } from "./proxy-pipeline";
import * as request from "./next/request";
import staticProxy from "./static-proxy";

export default staticProxy(inventory, pipeline, request);
`;

const RSC_REQUEST_ENTRY = "next-requests";
const RSC_PROXY = "virtual:next-to-start/rsc-proxy";
const rscHandlerLoader = (from: string, source: string) => `async function loadHandler(): Promise<typeof import(${JSON.stringify(relativeImport(from, source))})> {
  // @ts-ignore Vite RSC replaces this cross-environment import; no app-wide ambient types needed.
  const entry = await import.meta.viteRsc.loadModule("rsc", ${JSON.stringify(RSC_REQUEST_ENTRY)});
  return entry.handlers[${JSON.stringify(source)}]();
}`;
const rscRequestsText = (entry: string, handlers: readonly string[], proxyFile: string | null) =>
  `// Next runs App Router handlers and proxy.ts with react-server conditions. Keep them out of Start's SSR graph.
${proxyFile ? `// @ts-ignore Keep the exact filename Next selected.\nexport * as proxyModule from ${JSON.stringify(relativePath(entry, proxyFile))};\n` : ""}
export const handlers = {
${[...new Set(handlers)].map(source => `  ${JSON.stringify(source)}: () => import(${JSON.stringify(relativeImport(entry, source))}),`).join("\n")}
};
`;

const proxyPipelineText = (
  configImport: string,
  boundary: { handler: "proxy" | "middleware"; config: string | null },
) => `import appConfig from ${JSON.stringify(configImport)};
// @ts-ignore Resolved by the generated Vite plugin in both the Start and Nitro builds.
import { proxyModule } from ${JSON.stringify(RSC_PROXY)};
import { type Pipeline, type Proxy${boundary.config === null ? "" : ", type ProxyMatcher"} } from "./next/request";
const handlers = proxyModule as unknown as { default?: Proxy; proxy?: Proxy; middleware?: Proxy };
const proxy = handlers.${boundary.handler} || handlers.default;
if (typeof proxy !== "function") throw new TypeError("The migrated ${boundary.handler} must export a request handler");
${boundary.config === null ? "" : `// Next reads a statically extractable export const config, not the live module export.
const matcher = ((${boundary.config}) as unknown as { matcher?: ProxyMatcher | ProxyMatcher[] } | null | undefined)?.matcher;
`}export const pipeline: Pipeline = { config: appConfig, proxy${boundary.config === null ? "" : ", matcher"} };
`;

/** The exact selected module supplies the hooks, including named and star re-exports. */
const instrumentationEntryText = (source: string) => `import { definePlugin } from "nitro";
import { instrumentationStartup } from "./instrumentation-startup";
type Instrumentation = {
  register?: () => unknown;
  onRequestError?: (error: unknown, request: { path: string; method: string; headers: Record<string, string> }, context: {
    routerKind: "App Router"; routePath: string; routeType: "render";
  }) => unknown;
};
export default definePlugin(async (nitroApp) => {
  // Install the failure guard before the first await so both held and later requests see a 500.
  const outcome = instrumentationStartup(nitroApp);
  const h3 = nitroApp.h3;
  if (h3) {
    const onRequest = h3.config.onRequest;
    h3.config.onRequest = (event) => {
      if (outcome.error) throw outcome.error;
      return onRequest?.(event);
    };
    const onError = h3.config.onError;
    h3.config.onError = (error, event) => {
      if (outcome.error && (error === outcome.error || error.cause === outcome.error)) {
        return new Response(new TextEncoder().encode("Internal Server Error"), { status: 500 });
      }
      return onError?.(error, event);
    };
  }
  try {
    // Next sets this before evaluating the hook, including any modules it re-exports.
    process.env.NEXT_RUNTIME = "nodejs";
    // @ts-ignore Keep the exact filename Next selected.
    const hooks = await import(${JSON.stringify(source)}) as unknown as Instrumentation;
    await hooks.register?.();
    nitroApp.hooks.hook("error", (error, { event }) => {
      const request = event?.req;
      void hooks.onRequestError?.(
        error,
        { path: request ? new URL(request.url).pathname : "", method: request?.method ?? "", headers: Object.fromEntries(request?.headers ?? []) },
        { routerKind: "App Router", routePath: request ? new URL(request.url).pathname : "", routeType: "render" },
      );
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : typeof error === "string" ? error : "register() rejected";
    outcome.error = new Error("An error occurred while loading instrumentation hook: " + detail, { cause: error });
    if (!h3) throw outcome.error;
    console.error(outcome.error);
  }
});
`;

const serverEntryText = (
  hasProxy: boolean,
  actionModules: readonly string[] = [],
  configImport = "../app.config",
) => `// Written by the Next.js to TanStack Start codemod: next.config's redirects, rewrites and headers,
// then proxy.ts, run in front of TanStack Start, as they did in front of Next.js.
import { createServerEntry } from "${START_MODULES.serverEntry}";
import { createStartHandler } from "${START_MODULES.server}";

${hasProxy ? 'import { pipeline } from "./start/proxy-pipeline";' : `import appConfig from ${JSON.stringify(configImport)};`}
import { streamWithNavigation } from "./start/html-navigation";
${
  actionModules.length
    ? `// Start's RSC build lists the server functions it may run before it builds client components, from the
// modules the server reaches. Server actions only client components import would be missing from that
// list, and calling one would fail with "Server function info not found".
${actionModules.map((m) => `import ${JSON.stringify(m)};`).join("\n")}
`
    : ""
}import { runNextPipeline${hasProxy ? ", isPublicContinuation" : ""} } from "./start/next/request";
const fetch = createStartHandler(streamWithNavigation);
export default createServerEntry({
  fetch(request, opts) {
    ${hasProxy ? "if (isPublicContinuation(request)) return fetch(request, opts);\n    " : ""}return runNextPipeline(request, ${hasProxy ? "pipeline" : "{ config: appConfig }"}, (next) => fetch(next, opts));
  },
});
`;

/** next.config as the built server uses it: evaluated once when the app builds (src/start/next-config-at-build.ts). */
const NEXT_CONFIG_AT_BUILD = "virtual:next-to-start/config";

const basePathMiddlewareText = (configImport: string) => `// Nitro normally redirects an unmounted URL into its baseURL before Start can see it.
import appConfig from ${JSON.stringify(configImport)};
import { outsideBasePath, runNextPipeline } from "./next/request";

export default function mountGuard({ req, url }: { req: Request; url: URL }) {
  const basePath = (appConfig as { basePath?: string }).basePath;
  if (!outsideBasePath(url.pathname, basePath)) return;
  return runNextPipeline(req, { config: appConfig }, () => new Response(null, { status: 404 }));
}
`;

const routerText = `// Written by the Next.js to TanStack Start codemod.
import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "${ROUTER_PACKAGE}";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { routeTree } from "./routeTree.gen";
import { setActionRouter } from "./start/actions";
import { setPageRouter } from "./start/next-page-request";
import { pathPrefixRewrite } from "./start/path-prefix";
import { parseSearch, stringifySearch } from "./start/search";
import { shallowBrowserHistory } from "./start/shallow-history";

export function getRouter() {
  const queryClient = new QueryClient();
  const rewrite = pathPrefixRewrite();
  const browser = typeof window === "undefined" ? undefined : shallowBrowserHistory();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    ...(browser ? { history: browser.history } : {}),
    // Search params stay strings, as Next.js pages read them.
    parseSearch,
    stringifySearch,
    // Paths proxy.ts rewrites under a prefix (a locale) keep their URL in the browser, as in Next.js. Only
    // when there is one: under exactOptionalPropertyTypes, \`rewrite: undefined\` isn't an absent option.
    ...(rewrite ? { rewrite } : {}),
    // The request pipeline applies Next's configured slash policy before matching.
    trailingSlash: process.env.NEXT_TO_START_KEEP_TRAILING_SLASH ? "preserve" : "never",
    // Paths match case-sensitively, as in Next.js and as proxy.ts matchers and next.config sources match
    // them (src/start/next/request.ts): otherwise /ADMIN would render /admin without the proxy running.
    caseSensitive: true,
    scrollRestoration: true,
    defaultPreload: "intent",
  });
  browser?.connect(router);
  setupRouterSsrQueryIntegration({ router, queryClient });
  setActionRouter(router);
  // Server function calls from the browser carry the page the router is loading (src/start/next-page-request.ts).
  setPageRouter(router);
  return router;
}

declare module "${ROUTER_PACKAGE}" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
`;

const NEXT_SCRIPTS: [RegExp, string][] = [
  [/\bnext\s+typegen\b/g, "tsr generate"],
  [/\bnode\s+(?:\.\/)?\.next\/standalone\/server\.js\b/, "node .output/server/index.mjs"],
];

/** `next dev|build|start` and the options after it, up to the end of that command. */
const NEXT_COMMAND =
  /(?:\b(?:npx|bunx)\s+(?:-y\s+)?|\bpnpm\s+(?:exec\s+)?|\byarn\s+)?\bnext\s+(dev|build|start)\b((?:\s+[^\s;&|]+)*)/g;

/** The bundler switches Vite replaces, and Next's lint switch, which Vite has no counterpart for. */
const DROPPED_OPTIONS = new Set(["--turbo", "--turbopack", "--webpack", "--no-lint"]);

/**
 * One `next dev|build|start` command as Vite's or Nitro's: the bundler switches go, a dev port or
 * host becomes Vite's, a start port or host becomes the server's PORT or HOST. Options it can't
 * carry over are named in `left`.
 */
function migrateNextCommand(
  command: "dev" | "build" | "start",
  options: string,
): { text: string; left: string[] } {
  const tokens = options.trim().split(/\s+/).filter(Boolean);
  const kept: string[] = [];
  const env: string[] = [];
  const left: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const [flag, inline] = tokens[i]!.split("=", 2) as [string, string | undefined];
    const value = () => inline ?? tokens[++i];
    if (DROPPED_OPTIONS.has(flag)) continue;
    if ((flag === "-p" || flag === "--port") && command !== "build") {
      const port = value();
      if (command === "dev") kept.push(`--port ${port}`);
      else env.push(`PORT=${port}`);
      continue;
    }
    if ((flag === "-H" || flag === "--hostname") && command !== "build") {
      const host = value();
      if (command === "dev") kept.push(`--host ${host}`);
      else env.push(`HOST=${host}`);
      continue;
    }
    left.push(tokens[i]!);
  }
  const base =
    command === "start" ? "node .output/server/index.mjs" : `vite ${command}`;
  return {
    text: [...env, base, ...kept].join(" "),
    left,
  };
}

/** A script that still runs the Next.js CLI after the migration (next info, next lint, npx next ...). */
const RUNS_NEXT_CLI =
  /(?:^|[\s;&|(])(?:(?:npx|bunx)\s+(?:-y\s+)?|pnpm\s+(?:exec\s+|dlx\s+)?|yarn\s+(?:dlx\s+)?)?next(?:\s|$)/;

/**
 * The lowest version of a package the app already lists that Start's packages work with: plugin-react 6.0
 * takes @rolldown/plugin-babel 0.2, not 0.3; react-router-ssr-query's peers want react-query 5.102.
 */
const FLOORS: Record<string, string> = {
  "@vitejs/plugin-react": VERSIONS.devDependencies["@vitejs/plugin-react"],
  "@vitejs/plugin-rsc": VERSIONS.devDependencies["@vitejs/plugin-rsc"],
  vite: VERSIONS.devDependencies.vite,
  nitro: VERSIONS.devDependencies.nitro,
  "@tanstack/react-query": "^5.102.0",
};

/** True when the lowest version `range` allows is older than `version`; false when either can't be read. */
function olderThan(range: string, version: string): boolean {
  const parts = (text: string) =>
    /(\d+)\.(\d+)(?:\.(\d+))?/
      .exec(text)
      ?.slice(1)
      .map((n) => Number(n ?? 0));
  const [a, b] = [parts(range), parts(version)];
  if (!a || !b || /^(catalog|workspace|link|file|npm):/.test(range))
    return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! < b[i]!;
  return false;
}

/** The major of a version range, or NaN for `catalog:`, `workspace:*` and the like (kept as they are). */
function majorOf(range: string): number {
  const match = /(\d+)(?:\.\d+)?/.exec(range);
  return match && !/^(catalog|workspace|link|file|npm):/.test(range)
    ? Number(match[1])
    : NaN;
}

/**
 * A package.json script with the Next.js CLI's commands as Vite's and Nitro's, the route tree
 * generated before `tsc` reads it, and what it couldn't carry over: options of next dev/build/start
 * it doesn't know, and any other Next.js CLI command left (next info, next lint, ...).
 */
function migrateScript(script: string): { command: string; problems: string[] } {
  const problems: string[] = [];
  let next = script.replace(NEXT_COMMAND, (_all, command: "dev" | "build" | "start", options: string) => {
    const migrated = migrateNextCommand(command, options);
    if (migrated.left.length)
      problems.push(`next ${command} ${migrated.left.join(" ")}: no Vite or Nitro counterpart, so ${migrated.left.length === 1 ? "it was" : "they were"} dropped`);
    return migrated.text;
  });
  for (const [pattern, replacement] of NEXT_SCRIPTS)
    next = next.replace(pattern, replacement);
  const tsc = /(?:^| )tsc\b/.exec(next);
  if (tsc && !/(?:^|&&)\s*tsr generate\s*&&/.test(next.slice(0, tsc.index + 1)))
    next = `tsr generate && ${next}`;
  if (RUNS_NEXT_CLI.test(next))
    problems.push("it still runs the Next.js CLI, which the migration removes; replace or delete that command");
  return { command: next, problems };
}

/** The app's runtime and dev dependencies, by name, as `codemod/deps` declares them. */
interface ManifestSections {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

/**
 * `workspace`: what other packages in the repo declare for a dependency the
 * migration adds ("catalog:test", "^8.3.6"), so the app shares their copy.
 */
function startDependencies(
  json: ManifestSections,
  facts: ConfigFacts,
  remove: string[],
  workspace: Record<string, string> = {},
  /** What the app's own catalog refs resolve to ("catalog:" gives its entry), by name. */
  resolved: Record<string, string> = {},
  /** Catalog refs of the app's that were too old and got an explicit range instead: name, entry. */
  overridden: [string, string][] = [],
): ManifestSections {
  const out: ManifestSections = {
    dependencies: { ...json.dependencies },
    devDependencies: { ...json.devDependencies },
  };
  for (const section of ["dependencies", "devDependencies"] as const) {
    for (const name of remove) if (out[section]) delete out[section][name];
  }
  const add = (
    section: "dependencies" | "devDependencies",
    entries: Record<string, string>,
  ) => {
    out[section] ??= {};
    for (const [name, version] of Object.entries(entries)) {
      const other =
        section === "dependencies" ? "devDependencies" : "dependencies";
      const existing: string | undefined =
        out[section][name] ?? out[other]?.[name] ?? workspace[name];
      // A catalog ref of the app's own is checked by what its catalog entry says ("catalog:" has no major).
      const own = existing !== undefined && existing !== workspace[name];
      const effective =
        own && /^catalog:/.test(existing) ? resolved[name] : existing;
      const floor = FLOORS[name];
      if (
        existing &&
        effective &&
        !(majorOf(effective) < majorOf(version)) &&
        !(floor && olderThan(effective, floor))
      ) {
        if (!out[section][name]) {
          out[section][name] = existing;
          delete out[other]?.[name];
        }
        continue;
      }
      if (own && existing !== effective)
        overridden.push([name, effective ?? "an unreadable entry"]);
      delete out[other]?.[name];
      out[section][name] =
        effective && floor && majorOf(effective) === majorOf(version)
          ? floor
          : version;
    }
  };
  add("dependencies", VERSIONS.dependencies);
  // react-query depends on this exact query-core; the router integration peers on it with a wide
  // range. Install the pair together when introducing Query, or npm can install a second
  // QueryClient class whose private fields make it incompatible in src/router.tsx.
  if (!(json.dependencies?.["@tanstack/react-query"] ?? json.devDependencies?.["@tanstack/react-query"] ?? workspace["@tanstack/react-query"]))
    add("dependencies", { "@tanstack/query-core": QUERY_VERSION });
  add("devDependencies", VERSIONS.devDependencies);
  for (const [name, version] of Object.entries({
    ...VERSIONS.reactTypes,
    ...VERSIONS.typescript,
  })) {
    const section = out.dependencies?.[name]
      ? "dependencies"
      : out.devDependencies?.[name]
        ? "devDependencies"
        : null;
    if (section) add(section, { [name]: version });
  }
  // The stand-ins import react-dom/client and react-dom/server, which a Next.js app never needed types for
  // (nodejs.org lists @types/react only): without them its typecheck fails in src/start/.
  const listed = (name: string) => Boolean(out.dependencies?.[name] ?? out.devDependencies?.[name]);
  if (listed("typescript") && listed("@types/react") && !listed("@types/react-dom"))
    add("devDependencies", { "@types/react-dom": VERSIONS.reactTypes["@types/react-dom"] });
  if (facts.reactCompiler) add("devDependencies", VERSIONS.reactCompiler);
  if (facts.lingui) add("devDependencies", VERSIONS.lingui);
  if (facts.svgr) add("devDependencies", VERSIONS.svgr);
  if (facts.runtimeFiles) add("devDependencies", { ignore: "^7.0.5", picomatch: "^4.0.4", tinyglobby: "^0.2.17" });
  if (facts.mdx?.options) add("devDependencies", VERSIONS.mdx);
  if (facts.webVitals) add("dependencies", VERSIONS.webVitals);
  if (facts.proxyAssets || facts.pagesApi) {
    add("dependencies", VERSIONS.pagesApi);
    const has = (name: string) =>
      Boolean(out.dependencies?.[name] ?? out.devDependencies?.[name]);
    if (has("typescript") && !has("@types/node"))
      add("devDependencies", VERSIONS.nodeTypes);
  }
  if (facts.tailwind)
    add("devDependencies", { "@tailwindcss/vite": facts.tailwind });
  for (const section of ["dependencies", "devDependencies"] as const) {
    if (out[section])
      out[section] = Object.fromEntries(
        Object.entries(out[section]).sort(([a], [b]) => a.localeCompare(b)),
      );
  }
  return out;
}

/** tsconfig.json without Next.js's plugin and generated types, with the workspace aliases as paths. */
function migrateTsconfig(
  json: Record<string, any>,
  aliases: Record<string, string>,
  effective?: FromStep<ReturnType<typeof readAppTsconfig>>,
): Record<string, any> {
  const out = JSON.parse(JSON.stringify(json));
  const options = (out.compilerOptions ??= {});
  if (Array.isArray(options.plugins)) {
    options.plugins = options.plugins.filter(
      (p: { name?: string }) => p.name !== "next",
    );
    if (!options.plugins.length) delete options.plugins;
  }
  if (typeof options.target === "string" && /^es(3|5)$/i.test(options.target))
    options.target = "ES2017";
  if (
    typeof options.moduleResolution === "string" &&
    /^(node|node10|classic)$/i.test(options.moduleResolution)
  )
    options.moduleResolution = "bundler";
  if (!effective?.unresolved.length) {
    options.paths = effective ? { ...effective.compilerPaths } : { ...options.paths };
    for (const [from, to] of Object.entries(aliases))
      options.paths[from] = [effective ? tsconfigRelative(effective.base, inApp({ dir: effective.appDir }, to)) : `./${to}`];
  }
  if (Array.isArray(out.include))
    out.include = out.include.filter((p: string) => !p.includes(".next"));
  if (Array.isArray(out.exclude))
    out.exclude = out.exclude.filter((p: string) => p !== ".next");
  return out;
}
