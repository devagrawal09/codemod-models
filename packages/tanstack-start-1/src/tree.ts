import type { ShellTask } from "codemod/workflow";
import { generateRouteTrees as generateRouterTrees, type GenerateRouteTreesOptions } from "@codemod-models/tanstack-router-1/tree";
import type { StartProject } from "./project.ts";

// Imported by the workflow body: only codemod/workflow, the Router's tree entry and types here.

/**
 * From `@codemod-models/tanstack-start-1/tree`. A task that regenerates each Start
 * app's `routeTree.gen.ts` with TanStack's CLI after the steps that change
 * routes, with the options, target and footer Start's own plugin would use
 * (the footer is kept from the current tree). Needs `child_process`; a dry
 * run skips it.
 */
export function generateRouteTrees(projects: readonly StartProject[], options: GenerateRouteTreesOptions = {}): ShellTask {
  if (projects.length === 0) throw new Error("generateRouteTrees(): no projects; pass tanstackStart().projects");
  return generateRouterTrees(projects.map((p) => p.router), options);
}
