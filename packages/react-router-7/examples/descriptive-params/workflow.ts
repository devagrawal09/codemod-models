// Rename every `:id` param to say what it identifies: `/users/:id` gets
// `:userId`, `/teams/:teamId/members/:id` gets `:memberId`. The route
// declaration, params reads, useParams() types and href() calls all follow.

import { commitChanges, forEachFile, step } from "codemod/workflow";
import { reactRouter } from "../../src/index.ts"; // "@codemod-models/react-router-7" in a codemod of your own

export default async function main() {
  await step(
    "descriptive params",
    forEachFile({ include: "**/package.json", exclude: "**/node_modules/**" }, (file) => {
      const rr = reactRouter();
      let routes;
      try {
        routes = rr.routes(file.path);
      } catch {
        return; // not a React Router app
      }
      const changes = [];
      for (const route of routes) {
        const segments = (route.path ?? "").split("/");
        const at = segments.indexOf(":id");
        const noun = segments[at - 1] ?? route.fullPath.split("/").at(-2);
        if (at < 0 || !noun || noun.startsWith(":")) continue;
        const name = `${noun.replace(/s$/, "")}Id`;
        if (rr.canRenameParam(route, "id", name)) changes.push(...rr.renameParam(route, "id", name));
      }
      commitChanges(changes);
    }),
  );
}
