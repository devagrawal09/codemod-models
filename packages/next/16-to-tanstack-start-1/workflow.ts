import { dependencies, dependencyGraph } from "codemod/deps";
import { commitChanges, forEachFile, languageServer, step } from "codemod/workflow";
import { docker } from "@codemod-models/docker-1";
import { next } from "@codemod-models/next-16";
import { tanstackRouter } from "@codemod-models/tanstack-router-1";
import { tanstackStart } from "@codemod-models/tanstack-start-1";

type Params = { app?: string; finalize?: boolean | string; acceptConfigChanges?: boolean | string };

const enabled = (param: unknown) => param === true || param === "true";

/**
 * Moves one Next.js 16 app router app to TanStack Start. `--param app=<dir>` picks the app in a
 * monorepo. `--param finalize=true` also refreshes the lockfile, formats what was written and
 * checks a frozen install.
 */
export default async function nextToTanStackStart({ params }: { params: Params }) {
  const app = await step("Find the Next.js app", () => next().appRouterApp(params.app));

  const sources = await step("List the app's own modules", () => next().sourceFiles(app, { outside: tanstackStart().nextCompat.writtenDirs(app) }));

  const fonts = await step("Read the fonts the app loads", () => next().fonts(app, sources));

  const plan = await step("Plan a file route for each app router file", () =>
    tanstackRouter().nextCompat.planFileRoutes(next().appRouterFiles(app), { app: app.dir, documentLayouts: next().documentLayouts(app) }),
  );

  const routes = await step("Write the file routes", () => {
    const { changes, ...written } = tanstackStart().nextCompat.fileRoutes(next(), app, plan, fonts);
    commitChanges(changes);
    return written;
  });

  const standIns = await step("Write stand-ins for the next/* modules", () => {
    const { changes, ...written } = tanstackStart().nextCompat.standIns(app, fonts);
    commitChanges(changes);
    return written;
  });

  const code = await step("Point app code at the stand-ins and turn server actions into server functions", () => {
    const { changes, ...rewritten } = tanstackStart().nextCompat.appCode(next(), app, sources, plan);
    commitChanges(changes);
    return rewritten;
  });

  const tests = await step("Render router tests under TanStack Router", () => {
    const { changes, ...rewritten } = tanstackStart().nextCompat.routerTests(app, sources);
    commitChanges(changes);
    return rewritten;
  });

  const setup = await step("Replace next.config with app.config, vite.config and Start's entries", () => {
    const { changes, ...written } = tanstackStart().nextCompat.buildSetup(next(), app, code);
    commitChanges(changes);
    return written;
  });

  const packagesWithNextPeer = await step(
    "Find packages that import Next.js",
    dependencyGraph((graph) => [...new Set(graph.dependents("next", { includeThirdParty: true, kinds: "peer" }).map((edge) => edge.from.name))]),
  );

  const typesAndTests = await step("Alias next/* in tsconfig and the vitest config", () => {
    const { changes, ...rewritten } = tanstackStart().nextCompat.typeAndTestSetup(next(), app, packagesWithNextPeer);
    commitChanges(changes);
    return rewritten;
  });

  const scripts = await step("Run Vite instead of the Next.js CLI in package.json scripts", () => {
    const { changes, ...rewritten } = tanstackStart().nextCompat.packageScripts(app);
    commitChanges(changes);
    return rewritten;
  });

  const manifests = await step("Swap Next.js for TanStack Start in the dependencies", () => {
    const swap = tanstackStart().nextCompat.dependencySwap(app, setup, next().ownPackages());
    const repository = dependencies();
    const manifest = repository.package(app.dir)!;
    for (const { name, range, packages } of swap.raise) repository.bump(name, range, { in: packages });
    for (const { name, kind } of swap.remove) manifest.remove(name, { kinds: kind });
    for (const { name, range, kind } of swap.add) manifest.add(name, range, { kind });
    return { written: [...new Set(repository.edits.map((edit) => edit.file))] };
  });

  const inApp = app.dir === "." ? "**" : `${app.dir}/**`;
  const dockerfiles = await step(
    "Copy and start Nitro's output in Dockerfiles",
    forEachFile({ include: [`${inApp}/Dockerfile*`, `${inApp}/*.Dockerfile`, "Dockerfile*", "*.Dockerfile"] }, (file) => {
      const { read, apply } = docker();
      const image = next().dockerImage(file.path, read(file.text), app.dir);
      if (!image) return undefined;
      const rewritten = apply(image.dockerfile, tanstackStart().nitroServer(image.servers));
      const changed = rewritten.text !== file.text;
      if (changed) file.write(rewritten.text, { check: false });
      return { file: file.path, rewritten: changed, flagged: next().leftInImage(image, rewritten) };
    }),
  );

  const migrated = {
    app: app.dir,
    routes: routes.routes,
    skipped: routes.skipped,
    dropped: setup.dropped,
    unknown: setup.unknown,
    inlinedFiles: setup.inlinedFiles,
    routerTests: tests.routerTests,
    dockerfiles: dockerfiles.outputs.filter((dockerfile) => dockerfile.rewritten).map((dockerfile) => dockerfile.file),
    flagged: [...routes.flagged, ...fonts.flagged, ...tests.flagged, ...setup.flagged, ...typesAndTests.flagged, ...dockerfiles.outputs.flatMap((dockerfile) => dockerfile.flagged)],
  };
  if (!enabled(params.finalize)) return migrated;

  const written = [routes, standIns, code, tests, setup, typesAndTests, scripts, manifests].flatMap((result) => result.written).concat(migrated.dockerfiles);
  const lockfile = await step("Refresh the lockfile", dependencies().install({ allowConfigChanges: enabled(params.acceptConfigChanges) }));
  const formatted = await step("Format what the migration wrote", languageServer("typescript").format(written));
  const frozenInstall = await step("Check a frozen install", dependencies().install({ frozen: true }));
  return { ...migrated, finalize: { lockfile, formatted, frozenInstall } };
}
