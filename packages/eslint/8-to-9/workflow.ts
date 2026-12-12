// codemod run . : moves a project's root legacy ESLint config (.eslintrc.*) to
// eslint.config.js through FlatCompat. Then, when nothing was left for you and
// every plugin and shareable config it loads takes ESLint 9, bumps eslint to 9
// and adds @eslint/eslintrc and @eslint/js in the root package.json.
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { dependencies, semver } from "codemod/deps";
import { eslint } from "@codemod-models/eslint-8";
import { migrateConfig } from "./src/index.ts";

/** The eslint-8 model's SKIP_DIRS, as globs. */
const EXCLUDE = ["**/node_modules/**", "**/.git/**", "**/dist/**", "**/build/**", "**/coverage/**", "**/vendor/**"];
const ESLINT = "^9.39.0";
const ESLINTRC = "^3.3.1";
const ESLINT_JS = "^9.39.0";

interface Row {
  file: string;
  migrated?: true;
  to?: string;
  packages?: string[];
  reason?: string;
}

export default async function main() {
  const configs = await step(
    "Legacy ESLint configs to eslint.config.js",
    forEachFile({ include: ["**/.eslintrc", "**/.eslintrc.{js,cjs,json,yml,yaml}"], exclude: EXCLUDE }, (file) => {
      const language = file.path.endsWith(".json") ? "json" : /(^|\/)\.eslintrc(\.ya?ml)?$/.test(file.path) ? "yaml" : "tsx";
      const result = migrateConfig(parse(file, { language }).root());
      commitChanges(result.changes);
      if (result.left) return { file: file.path, reason: result.left } satisfies Row;
      return result.migrated ? ({ file: file.path, migrated: true, to: result.to!, packages: result.packages } satisfies Row) : undefined;
    }),
  );
  const rows = configs.outputs as Row[];
  const leftForYou = rows.filter((r) => r.reason).map((r) => ({ file: r.file, reason: r.reason! }));
  const migrated = rows.filter((r) => r.migrated);

  const deps = await step("ESLint 9 in package.json where nothing was left", () => {
    const out = { updated: [] as string[], left: [] as { file: string; reason: string }[] };
    if (leftForYou.length || !migrated.length) return out;
    const pkg = dependencies().packages({ all: true }).find((p) => p.dir === ".");
    const current = pkg?.declaration("eslint");
    if (!pkg || !current) return out;
    const es = eslint({ checkVersion: false });
    const old = migrated.flatMap((r) => r.packages ?? []).map((name) => es.installedPackage(name)).filter((p) => p.acceptsEslint9 === false);
    if (old.length) {
      out.left.push({ file: pkg.manifest, reason: `ESLint stays on ${current.range}: ${old.map((p) => `${p.package}@${p.version} takes eslint ${p.eslintPeer}`).join(", ")}; upgrade them, then eslint to 9.` });
      return out;
    }
    if ((semver.major(current.minVersion() ?? "0.0.0") ?? 0) < 9) pkg.bump("eslint", ESLINT);
    if (!pkg.declaration("@eslint/eslintrc")) pkg.add("@eslint/eslintrc", ESLINTRC, { kind: "dev" });
    if (!pkg.declaration("@eslint/js")) pkg.add("@eslint/js", ESLINT_JS, { kind: "dev" });
    out.updated.push(pkg.manifest);
    return out;
  });
  leftForYou.push(...deps.left);

  return { migrated: migrated.map((r) => ({ file: r.file, to: r.to! })), leftForYou, packages: deps.updated };
}
