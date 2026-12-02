import { commitChanges, step } from "codemod/workflow";
import { orpc } from "@codemod-models/orpc-1";

// codemod run ./examples/rename-procedure --param from=planet.find --param to=lookup
export default async function main({ params }: { params: Record<string, string> }) {
  await step("Rename the procedure", () => {
    const path = params.from!.split(".");
    const model = orpc();
    const routers = model.findRootRouters().filter((r) => model.entryAt(r, path));
    if (routers.length !== 1) {
      throw new Error(`${routers.length} root routers have '${params.from}'; this example renames it in exactly one`);
    }
    commitChanges(model.renameProcedure(routers[0], path, params.to!));
  });
}
