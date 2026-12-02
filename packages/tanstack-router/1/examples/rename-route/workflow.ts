// codemod run . --param from=/posts --param to=/blog
import { commitChanges, step } from "codemod/workflow";
import { tanstackRouter } from "@codemod-models/tanstack-router-1";
import { generateRouteTrees } from "@codemod-models/tanstack-router-1/tree";

export default async function main({ params }: { params: { from: string; to: string; project?: string } }) {
  const projects = await step("Move the route", () => {
    const router = tanstackRouter({ project: params.project });
    // Files under the route move too; every literal <Link to>, navigate(),
    // redirect(), useSearch({ from }) and getRouteApi() id follows.
    commitChanges(router.moveRoute(params.from, params.to));
    return router.projects;
  });
  await step("Regenerate route trees", generateRouteTrees(projects));
}
