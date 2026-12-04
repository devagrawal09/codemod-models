// codemod workflow run -w packages/next/16-to-tanstack-start-1 -t path/to/app
// Moves one Next.js 16 app router app to TanStack Start. Run it on the app's
// directory, or on a monorepo root with --param app=apps/web.
// --param finalize=true also refreshes the lockfile, checks a frozen install,
// generates the route tree and formats what it wrote (README: Finalize).
import { dependencyGraph } from "codemod/deps";
import { fail, forEachFile, step } from "codemod/workflow";
import { findStartApp, migrateDockerfileAt, planStartRoutes, rewriteAppCode, rewriteAppConfig, rewriteRouterTests, writeStartRoutes } from "./src/index.ts";
import {
  changedByMigration,
  findBinTask,
  finalizeOptions,
  formatTask,
  foundBin,
  gitStatus,
  parseGitStatus,
  refreshTask,
  routeCliCandidates,
  routeCliFromApp,
  routeTreeTask,
  scriptTask,
  tail,
  verifyTask,
  versionProblem,
  versionTask,
} from "./src/finalize-commands.ts";
// These read the target: only inside steps.
import { configChanges, filesToFormat, planFinalize, readConfig } from "./src/finalize.ts";

type Params = { app?: string; finalize?: boolean | string; formatScript?: string; acceptConfigChanges?: boolean | string };

export default async function main({ params, dryRun }: { params: Params; dryRun: boolean }) {
  const finalize = finalizeOptions(params);
  // Which files were already changed, so formatting touches only what the migration wrote.
  const before = finalize.enabled && !dryRun ? await step("Finalize: note changed files", gitStatus()) : null;

  const app = await step("Find the Next.js app", () => findStartApp(params));
  const plan = await step("Plan routes", () => planStartRoutes(app));
  const routes = await step("Write route files", () => writeStartRoutes(app, plan));
  const code = await step("Rewrite app code", () => rewriteAppCode(app, plan));
  const tests = await step("Rewrite router tests", () => rewriteRouterTests(app));
  // Packages that list next as a peer import next/* themselves, so tests have to load them through Vite's aliases.
  const nextPeers = await step(
    "Find packages that import Next.js",
    dependencyGraph((graph) => [...new Set(graph.dependents("next", { includeThirdParty: true, kinds: "peer" }).map((edge) => edge.from.name))]),
  );
  const config = await step("Rewrite app config", () => rewriteAppConfig(app, code, nextPeers));
  // The app's Dockerfiles and the root's. jssg has no Dockerfile parser: the step edits lines and writes the file whole.
  const prefix = app.dir === "." ? "" : `${app.dir}/`;
  const dockerfileGlobs = [`${prefix}**/Dockerfile*`, `${prefix}**/*.Dockerfile`, "Dockerfile*", "*.Dockerfile"];
  const docker = await step(
    "Rewrite Dockerfiles",
    forEachFile({ include: dockerfileGlobs }, (file) => {
      const migrated = migrateDockerfileAt(file.path, file.text, app.dir);
      if (migrated?.text !== undefined) file.write(migrated.text, { check: false });
      return migrated ? { file: file.path, rewritten: migrated.text !== undefined, flagged: migrated.flagged } : undefined;
    }),
  );
  const dockerfiles = docker.outputs.filter((d) => d.rewritten).map((d) => d.file);
  // Left for a person: each with its file, and its line where there is one.
  const flagged = [...routes.flagged, ...tests.flagged, ...config.flagged, ...docker.outputs.flatMap((d) => d.flagged)];
  const result = { app: app.dir, ...routes, ...config, routerTests: tests.routerTests, dockerfiles, flagged };
  if (!finalize.enabled) return result;
  // A dry run installs, generates and formats nothing.
  if (dryRun) return { ...result, finalize: { skipped: "dry run: nothing is installed, generated or formatted" } };

  const after = await step("Finalize: note files the migration wrote", gitStatus());
  const written =
    before && !before.skipped && before.exitCode === 0 && after && !after.skipped && after.exitCode === 0
      ? changedByMigration(parseGitStatus(before.stdout), parseGitStatus(after.stdout))
      : null;
  const setup = await step("Finalize: plan", () => planFinalize(app.dir, finalize));
  const report: Record<string, unknown> = {};
  const problems: string[] = [];

  // 1. Refresh the lockfile with the repo's package manager, at the target's root.
  let installed = false;
  let managerVersion = "";
  if (!setup.manager) {
    report.lockfile = { status: "not run", why: setup.blocked };
    problems.push(`lockfile: ${setup.blocked}`);
  } else {
    const { name, declared, lockfile } = setup.manager;
    const version = await step(`Finalize: ${name} version`, versionTask(name));
    const problem = version.skipped ? `${name} --version didn't run` : versionProblem(name, declared, version);
    if (problem || version.skipped) {
      report.lockfile = { status: "not run", manager: name, why: problem };
      problems.push(`lockfile: ${problem}`);
    } else {
      managerVersion = version.stdout.trim().split("\n").at(-1)!.trim();
      await step(`Finalize: refresh ${lockfile}`, refreshTask(name, managerVersion));
      installed = true;
      const changes = await step("Finalize: check package manager config", () => configChanges(setup.config, readConfig(setup.config)));
      report.lockfile = { status: "refreshed", manager: `${name}@${managerVersion}`, lockfile, configChanges: changes };
      if (changes.length && !finalize.acceptConfigChanges) {
        problems.push(
          `the install changed ${changes.map((c) => c.file).join(", ")} (${changes.flatMap((c) => c.added.map((l) => `+ ${l.trim()}`).concat(c.removed.map((l) => `- ${l.trim()}`))).join("; ")}). ` +
            "That can relax a repo policy (pnpm adds a release newer than minimumReleaseAge to minimumReleaseAgeExclude): review the change, then keep it or pin an older version. " +
            "Pass --param acceptConfigChanges=true to accept such changes without failing",
        );
      }
    }
  }

  // 2. Generate the route tree with the app's own TanStack Router CLI.
  const tsrPaths = routeCliCandidates(app.dir);
  const tsr = installed ? foundBin(tsrPaths, await step("Finalize: find tsr", findBinTask(tsrPaths))) : null;
  const bin = tsr ? routeCliFromApp(app.dir, tsr) : null;
  if (!installed) report.routeTree = { status: "not run", why: "needs the install above" };
  else if (!bin) {
    const why = setup.routeCli ? "the install left no node_modules/.bin/tsr" : `${app.dir}/package.json doesn't declare @tanstack/router-cli`;
    report.routeTree = { status: "not run", why: `${why}: run \`tsr generate\` in ${app.dir}` };
    problems.push(`route tree: ${why}`);
  } else {
    const generated = await step("Finalize: generate the route tree", routeTreeTask(app.dir, bin));
    report.routeTree = { status: "generated", command: `${bin} generate`, output: generated.skipped ? "" : tail(generated, 5) };
  }

  // 3. Format the files the migration wrote, with the repo's formatter.
  if (setup.formatScript) {
    if (!setup.formatScript.found) {
      report.format = { status: "not run", why: `the root package.json has no "${setup.formatScript.name}" script` };
      problems.push(`format: no "${setup.formatScript.name}" script`);
    } else if (!setup.manager) {
      report.format = { status: "not run", why: "no package manager to run the script with" };
    } else {
      const formatted = await step(`Finalize: format (${setup.formatScript.name})`, scriptTask(setup.manager.name, setup.formatScript.name));
      report.format = { status: "formatted", script: setup.formatScript.name, output: formatted.skipped ? "" : tail(formatted, 5) };
    }
  } else if (setup.formatters.length !== 1) {
    const why = setup.formatters.length
      ? `more than one formatter is set up (${setup.formatters.join(", ")}): pass --param formatScript=<root script> to pick one`
      : "no formatter found (oxfmt, prettier or biome declared at the root with its config): format the changed files yourself, or pass --param formatScript=<root script>";
    report.format = { status: "not run", why };
  } else if (!written) {
    report.format = { status: "not run", why: "the target isn't a git checkout, so the files the migration wrote can't be told apart: pass --param formatScript=<root script>" };
  } else {
    const formatter = setup.formatters[0]!;
    const formatterPaths = [`node_modules/.bin/${formatter}`];
    const formatterFound = foundBin(formatterPaths, await step("Finalize: find the formatter", findBinTask(formatterPaths)));
    const paths = formatterFound ? await step("Finalize: list the files to format", () => filesToFormat(formatter, written.changed)) : [];
    if (!formatterFound) {
      report.format = { status: "not run", why: `node_modules/.bin/${formatter} isn't installed` };
      problems.push(`format: node_modules/.bin/${formatter} isn't installed`);
    } else if (paths.length) {
      await step(`Finalize: format with ${formatter}`, formatTask(formatter, `./${formatterFound}`, paths));
      report.format = { status: "formatted", formatter, files: paths.length, skippedAlreadyChanged: written.alreadyChanged };
    } else report.format = { status: "formatted", formatter, files: 0 };
  }

  // 4. The install CI runs, after everything above.
  if (installed && setup.manager) {
    const verified = await step("Finalize: frozen install", verifyTask(setup.manager.name, managerVersion));
    const passed = !verified.skipped && verified.exitCode === 0;
    report.frozenInstall = passed ? { status: "passed" } : { status: "failed", output: verified.skipped ? "" : tail(verified) };
    if (!passed) problems.push("frozen install: the lockfile is still behind the manifests (see finalize.frozenInstall.output)");
  }

  const output = { ...result, finalize: report };
  if (problems.length) fail(`finalize: ${problems.join("\n")}`, { output: output as never });
  return output;
}
