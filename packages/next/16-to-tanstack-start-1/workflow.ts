// codemod workflow run -w packages/next/16-to-tanstack-start-1 -t path/to/app
// Moves one Next.js 16 app router app to TanStack Start. Run it on the app's
// directory, or on a monorepo root with --param app=apps/web.
import { dependencyGraph } from "codemod/deps";
import { forEachFile, step } from "codemod/workflow";
import { findStartApp, migrateDockerfileAt, planStartRoutes, rewriteAppCode, rewriteAppConfig, rewriteRouterTests, writeStartRoutes } from "./src/index.ts";

export default async function main({ params }: { params: { app?: string } }) {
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
  return { app: app.dir, ...routes, ...config, routerTests: tests.routerTests, dockerfiles, flagged };
}
