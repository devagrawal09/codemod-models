import { commitChanges, step, type CommitChange } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";
import { betterAuth } from "@codemod-models/better-auth-1";

const SOURCE = /\.(tsx?|jsx?|mts|cts|mjs|cjs)$/;

// codemod run ./examples/keep-current
// Moves plugin imports to the packages they moved to by the app's 1.x minor
// (declaring each package at better-auth's range) and renames endpoints 1.x renamed.
export default async function main() {
  await step("Keep Better Auth code current", () => {
    const model = betterAuth();
    const deps = dependencies();
    const changes: CommitChange[] = [];
    const declared = new Set<string>();
    for (const path of files.list("**/*")) {
      if (!SOURCE.test(path) || path.includes("node_modules/") || path.endsWith(".d.ts")) continue;
      const text = files.read(path);
      if (!text.includes("better-auth")) continue;
      const root = parse({ text, path }).root();

      const moves = model.findMovedImports(root);
      changes.push(...model.moveImports(moves));
      const pkg = deps.packageOf(path, { all: true });
      const range = pkg?.declaration("better-auth")?.range;
      for (const move of moves) {
        if (!pkg || !range || pkg.declaration(move.package) || declared.has(`${pkg.dir}:${move.package}`)) continue;
        declared.add(`${pkg.dir}:${move.package}`);
        deps.add(move.package, range, { to: pkg });
      }

      for (const renamed of model.findRenamedCalls(root)) {
        changes.push(...(renamed.side === "server" ? model.renameApiCall(renamed.call, renamed.to) : model.renameClientCall(renamed.call, renamed.to)));
      }
    }
    commitChanges(changes);
  });
}
