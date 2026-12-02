// Run after the Start version in package.json is 1.132 or later: codemod run .
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { tanstackStart } from "@codemod-models/tanstack-start-1";
import { generateRouteTrees } from "@codemod-models/tanstack-start-1/tree";

export default async function main() {
  await step(
    "Move server APIs",
    forEachFile({ containing: "@tanstack/" }, (file) => {
      const start = tanstackStart();
      const root = parse(file).root();
      // Only apps already on the v1 APIs; an app still on 1.131 keeps createServerFileRoute.
      if (start.projectOf(root)?.era !== "v1") return;
      commitChanges([
        ...start.findServerRoutes(root).flatMap((route) => start.migrateServerRoute(route)),
        ...[...start.findServerFns(root), ...start.findMiddlewares(root)].flatMap((fn) => start.migrateValidator(fn)),
      ]);
    }),
  );
  const projects = await step("Find Start apps", () => tanstackStart().projects);
  await step("Regenerate route trees", generateRouteTrees(projects));
}
