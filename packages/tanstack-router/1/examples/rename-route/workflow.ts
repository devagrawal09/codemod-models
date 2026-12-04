import { commitChanges, step } from "codemod/workflow";
import { tanstackRouter } from "@codemod-models/tanstack-router-1";
import { generateRouteTrees } from "@codemod-models/tanstack-router-1/tree";

/**
 * Moves a route and everything that names it: `codemod run . --param from=/posts --param to=/blog`.
 * Files under the route move too, and every literal `<Link to>`, `navigate()`, `redirect()`,
 * `useSearch({ from })` and `getRouteApi()` id follows.
 */
export default async function main({ params }: { params: { from: string; to: string; project?: string } }) {
  const projects = await step("Move the route", () => {
    const router = tanstackRouter({ project: params.project });
    commitChanges(router.moveRoute(params.from, params.to));
    return router.projects;
  });
  await step("Regenerate route trees", generateRouteTrees(projects));
}
