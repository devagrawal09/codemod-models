// Zod 3 → 4 for every package whose zod serves Zod 3 from `zod`: rewrites
// Zod 3's removed and changed APIs (keeping their behaviour), moves the
// result off Zod 4's deprecated APIs, bumps zod to ^4.0.0, and returns what
// is left for a person, file by file.
import { parse } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { zod as zod4 } from "@codemod-models/zod-4";

import { findManualSteps, migrateFile } from "./src/index.ts";

const EXTENSIONS = ["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"];
const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/.next/**"];

export default async function main() {
  const packages = await step("Find packages on Zod 3", () =>
    dependencies()
      .declarations("zod")
      .filter((d) => {
        let version: string | null = null;
        try {
          version = d.installed()?.version ?? null;
        } catch {
          version = null;
        }
        if (version && d.accepts(version) === false) version = null;
        return Number((version ?? d.minVersion() ?? "").split(".")[0]) === 3;
      })
      .map((d) => d.package.dir),
  );
  if (!packages.length) return { packages, leftForYou: [] };
  const files = {
    include: packages.flatMap((dir) => EXTENSIONS.map((ext) => (dir === "." ? `**/*.${ext}` : `${dir}/**/*.${ext}`))),
    exclude: EXCLUDE,
  };

  const rewritten = await step("Rewrite Zod 3 APIs", forEachFile(files, (file) => {
    if (!packages.includes(zodOwner(file.path))) return undefined;
    const root = parse(file).root();
    const left = findManualSteps(root).map((m) => `${file.path}:${m.node.range().start.line + 1}: ${m.api}: ${m.reason}`);
    commitChanges(migrateFile(root));
    return left.length ? left : undefined;
  }));

  await step("Move off Zod 4's deprecated APIs", forEachFile(files, (file) => {
    if (!packages.includes(zodOwner(file.path))) return;
    const root = parse(file).root();
    // package.json still declares zod 3 until the last step.
    commitChanges(zod4({ checkVersion: false }).replaceDeprecated(root));
  }));

  await step("Bump zod to ^4.0.0", () => {
    dependencies().bump("zod", "^4.0.0", { in: packages });
  });

  return { packages, leftForYou: rewritten.outputs.flat() };
}

/** The dir of the nearest package.json at or above `path` that declares zod (a nested package may be on another major). */
function zodOwner(path: string): string {
  const owners = dependencies()
    .packages({ all: true })
    .filter((pkg) => (pkg.dir === "." || path.startsWith(`${pkg.dir}/`)) && pkg.declaration("zod"))
    .sort((a, b) => b.dir.length - a.dir.length);
  return owners[0]?.dir ?? "";
}
