import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { tanstackReactStart } from "@codemod-models/tanstack-react-start-1";
import { generateRouteTrees } from "@codemod-models/tanstack-start-1/tree";

/**
 * Moves server routes and validators to the v1 APIs: `codemod run .`, once the Start version in
 * package.json is 1.132 or later. An app still on 1.131 keeps `createServerFileRoute`.
 */
export default async function main() {
  await step(
    "Move server APIs",
    forEachFile({ containing: "@tanstack/" }, (file) => {
      const start = tanstackReactStart();
      const root = parse(file).root();
      if (start.projectOf(root)?.era !== "v1") return;
      commitChanges([
        ...start.findServerRoutes(root).flatMap((route) => start.migrateServerRoute(route)),
        ...[...start.findServerFns(root), ...start.findMiddlewares(root)].flatMap((fn) => start.migrateValidator(fn)),
      ]);
    }),
  );
  const projects = await step("Find Start apps", () => tanstackReactStart().projects);
  await step("Regenerate route trees", generateRouteTrees(projects));
}
