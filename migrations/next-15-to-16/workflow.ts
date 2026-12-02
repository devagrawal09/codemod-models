// codemod run . : moves every Next.js 15 app in the target to Next.js 16.
// It rewrites the code first, while package.json still declares 15, and
// bumps `next` last.
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { next as next15 } from "@codemod-models/next-15";
import { migrateCacheApis, migrateMiddlewareToProxy, migrateRequestApis } from "./src/index.ts";

const EXTENSIONS = ["ts", "tsx", "js", "jsx", "mts", "mjs"];

export default async function main() {
  const apps = await step("Find Next.js 15 apps", () => next15().findApps().map((app) => app.dir));
  if (!apps.length) return { apps, leftForYou: [] };

  await step("Move middleware.ts to proxy.ts", () => {
    for (const dir of apps) commitChanges(migrateMiddlewareToProxy(dir === "." ? "package.json" : `${dir}/package.json`));
  });

  const rewritten = await step(
    "Await request APIs and rename cache APIs",
    forEachFile(
      {
        include: apps.flatMap((dir) => EXTENSIONS.map((ext) => (dir === "." ? `**/*.${ext}` : `${dir}/**/*.${ext}`))),
        exclude: ["**/node_modules/**", "**/.next/**"],
      },
      (file) => {
        // A nested app that is already on 16 is left alone.
        if (next15({ checkVersion: false }).appOf(file.path).major !== 15) return undefined;
        const root = parse(file).root();
        const changes = [...migrateCacheApis(root)];
        const left: string[] = [];
        try {
          changes.push(...migrateRequestApis(root));
        } catch (error) {
          left.push(error instanceof Error ? error.message : String(error));
        }
        commitChanges(changes);
        return left.length ? left : undefined;
      },
    ),
  );

  await step("Bump next to ^16.0.0", () => {
    const deps = dependencies();
    deps.bump("next", "^16.0.0", { in: apps });
    deps.bump("eslint-config-next", "^16.0.0", { in: apps });
  });

  return { apps, leftForYou: rewritten.outputs.flat() };
}
