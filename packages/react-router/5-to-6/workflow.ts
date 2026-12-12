// codemod run . : moves every React Router 5 app in the target to React Router 6.
// It rewrites the code first, while package.json still declares 5, and bumps
// react-router-dom last, only for apps where no file was left for you.
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { reactRouter } from "@codemod-models/react-router-5";
import { migrateFile } from "./src/index.ts";

const EXTENSIONS = ["tsx", "ts", "jsx", "js", "mjs", "mts", "cjs", "cts"];
const RANGE = "^6.30.0";

export default async function main() {
  const trees = await step("Find React Router 5 apps and check their Switch trees", () => {
    const rr = reactRouter();
    return rr.findApps().map(({ dir }) => ({
      dir,
      multipleSwitchTrees: rr.switches(dir === "." ? "package.json" : `${dir}/package.json`).length > 1,
    }));
  });
  const apps = trees.map(({ dir }) => dir);
  if (!apps.length) return { apps, migrated: [], leftForYou: [] };
  // Share only the boolean result of the preflight with the file workers.
  const nearestFirst = [...trees].sort((a, b) => b.dir.length - a.dir.length);

  const rewritten = await step(
    "Switch, Route, Redirect and useHistory to v6",
    forEachFile(
      {
        include: apps.flatMap((dir) => EXTENSIONS.map((ext) => (dir === "." ? `**/*.${ext}` : `${dir}/**/*.${ext}`))),
        exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/*.d.{ts,mts,cts}"],
      },
      (file) => {
        if (!/react-router/.test(file.text ?? "")) return undefined;
        // JavaScript parses as TSX, as the models read it: JSX in .js files included.
        const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
        const tree = nearestFirst.find(({ dir }) => dir === "." || file.path.startsWith(`${dir}/`));
        const result = migrateFile(root, { multipleSwitchTrees: tree?.multipleSwitchTrees });
        commitChanges(result.changes);
        return result.left ? { file: file.path, reason: result.left } : undefined;
      },
    ),
  );
  const leftForYou = rewritten.outputs.filter((o): o is { file: string; reason: string } => !!o);

  const migrated = apps.filter((dir) => !leftForYou.some((l) => dir === "." || l.file.startsWith(`${dir}/`)));
  await step("Bump react-router-dom to ^6.30.0 where nothing was left", () => {
    if (!migrated.length) return;
    const deps = dependencies();
    for (const pkg of deps.packages({ all: true })) {
      if (!migrated.includes(pkg.dir)) continue;
      for (const name of ["react-router-dom", "react-router"]) if (pkg.declaration(name)) pkg.bump(name, RANGE);
      // React Router 6 ships its own types.
      for (const name of ["@types/react-router-dom", "@types/react-router"]) if (pkg.declaration(name)) pkg.remove(name);
    }
  });

  return { apps, migrated, leftForYou };
}
