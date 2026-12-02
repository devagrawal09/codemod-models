import { shell, type ShellTask } from "codemod/workflow";
import type { Project } from "./project.ts";

// Imported by the workflow body: only codemod/workflow and types here.

export interface GenerateRouteTreesOptions {
  /**
   * The CLI package `npx` runs when a project doesn't declare
   * `@tanstack/router-cli`. Default `@tanstack/router-cli@1`.
   */
  cli?: string;
}

function sh(text: string): string {
  return `'${text.replaceAll("'", `'\\''`)}'`;
}

/** Option keys `tsr generate` reads from tsr.config.json. */
const JSON_OPTIONS = new Set([
  "target", "routesDirectory", "generatedRouteTree", "quoteStyle", "semicolons", "disableTypes", "addExtensions",
  "enableRouteTreeFormatting", "routeFilePrefix", "routeFileIgnorePrefix", "routeFileIgnorePattern", "indexToken",
  "routeToken", "routeTreeFileHeader", "routeTreeFileFooter", "autoCodeSplitting", "disableLogging", "customScaffolding",
  "pathParamsAllowedCharacters", "importRoutesUsingAbsolutePaths", "virtualRouteConfig", "tmpDir",
]);

/**
 * From `@codemod-models/tanstack-router-1/tree`, which the workflow body can
 * import (the main entry needs a step). A task that regenerates each project's `routeTree.gen.ts` with TanStack's
 * CLI (`tsr generate`), after the steps that add, move or remove routes.
 * Needs the `child_process` capability, and Node with npx on the machine.
 * A dry run skips it, so the tree's change isn't in a dry run's diff.
 *
 * ```ts
 * const projects = await step("Add routes", () => {
 *   const router = tanstackRouter();
 *   commitChanges(router.addRoute("/posts/$postId/comments"));
 *   return router.projects;
 * });
 * await step("Regenerate route trees", generateRouteTrees(projects));
 * ```
 *
 * `tsr generate` reads only tsr.config.json, so for a project configured in
 * its bundler config, the step writes those options to a tsr.config.json
 * for the run and removes it after.
 */
export function generateRouteTrees(projects: readonly Project[], options: GenerateRouteTreesOptions = {}): ShellTask {
  if (projects.length === 0) throw new Error("generateRouteTrees(): no projects; pass tanstackRouter().projects");
  const cli = options.cli ?? "@tanstack/router-cli@1";
  const commands = projects.map((project) => {
    const run = project.hasCli ? "npx --no-install tsr generate" : `npx --yes ${sh(cli)} generate`;
    let command = run;
    if (project.bundlerOptions) {
      const blocked = project.unreadableOptions.filter((key) => JSON_OPTIONS.has(key));
      if (blocked.length) {
        throw new Error(
          `generateRouteTrees(): ${project.configSource} sets ${blocked.join(", ")} with code, which tsr generate can't be given. Move the router options to ${project.dir}/tsr.config.json.`,
        );
      }
      const json = JSON.stringify(Object.fromEntries(Object.entries(project.bundlerOptions).filter(([k]) => JSON_OPTIONS.has(k))));
      command = `printf '%s' ${sh(json)} > tsr.config.json && { ${run}; status=$?; rm -f tsr.config.json; exit $status; }`;
    }
    return `(cd ${sh(project.dir)} && ${command})`;
  });
  return shell(commands.join(" && "));
}
