// codemod run . : moves every Next.js 14 app in the target to Next.js 15.
// It rewrites the code first, while package.json still declares 14, and
// bumps `next` last.
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { next as next14 } from "@codemod-models/next-14";
import { migrateRequestApis, requestApiTodo } from "./src/index.ts";

const EXTENSIONS = ["ts", "tsx", "js", "jsx", "mts", "mjs"];

export default async function main() {
  const apps = await step("Find Next.js 14 apps", () => next14().findApps().map((app) => app.dir));
  if (!apps.length) return { apps, leftForYou: [] };

  const rewritten = await step(
    "Await request APIs",
    forEachFile(
      {
        include: apps.flatMap((dir) => EXTENSIONS.map((ext) => (dir === "." ? `**/*.${ext}` : `${dir}/**/*.${ext}`))),
        exclude: ["**/node_modules/**", "**/.next/**"],
      },
      (file) => {
        // A nested app that is already on 15 is left alone.
        if (next14({ checkVersion: false }).appOf(file.path).major !== 14) return undefined;
        const root = parse(file).root();
        try {
          commitChanges(migrateRequestApis(root));
          return undefined;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          // The file keeps its code, with a TODO at the top saying what to look at.
          commitChanges(requestApiTodo(root, message));
          return [message];
        }
      },
    ),
  );

  await step("Bump next to ^15.0.0", () => {
    const deps = dependencies();
    deps.bump("next", "^15.0.0", { in: apps });
    deps.bump("eslint-config-next", "^15.0.0", { in: apps });
  });

  return { apps, leftForYou: rewritten.outputs.flat() };
}
