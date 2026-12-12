// codemod run . : moves Jest 29 test files and static jest.config files to
// Vitest 3. Test files first, while the Jest config still marks the project;
// then configs; then, for each package declaring Jest 29 where nothing was
// left for you, its dependencies and test scripts.
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { dependencies, semver } from "codemod/deps";
import { jest } from "@codemod-models/jest-29";
import { migrateConfig, migrateFile, runnerOf } from "./src/index.ts";

const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**"];
const VITEST = "^3.2.4";
/** Jest's own packages, which nothing needs after the move. */
const JEST_PACKAGES = ["jest", "ts-jest", "babel-jest", "@types/jest", "@jest/globals", "jest-environment-jsdom", "jest-environment-node"];

interface Row {
  file: string;
  migrated?: true;
  reason?: string;
  to?: string;
  test?: Record<string, unknown>;
}

/** Why a file's project is off limits: declared on another Jest major. Null when it may move. */
function versionBlock(path: string): string | null {
  try {
    jest().projectOf(path);
    return null;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return /not Jest 29/.test(message) ? message : null;
  }
}

const dirOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".");
const under = (dir: string, path: string) => dir === "." || path === dir || path.startsWith(dir + "/");

export default async function main() {
  const tests = await step(
    "Jest test files to Vitest",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: [...EXCLUDE, "**/*.d.{ts,mts,cts}", "**/jest.config.*", "**/vitest.config.*", "**/vite.config.*"] }, (file) => {
      if (!/jest/.test(file.text)) return undefined;
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const runner = runnerOf(file.path);
      if (runner === "jest") {
        const blocked = versionBlock(file.path);
        if (blocked) return { file: file.path, reason: blocked } satisfies Row;
      }
      const result = migrateFile(root, { runner });
      commitChanges(result.changes);
      if (result.left) return { file: file.path, reason: result.left } satisfies Row;
      return result.migrated ? ({ file: file.path, migrated: true } satisfies Row) : undefined;
    }),
  );

  const configs = await step(
    "jest.config files to vitest.config.mjs",
    forEachFile({ include: ["**/jest.config.{js,mjs,cjs,ts,mts,cts,json}"], exclude: EXCLUDE }, (file) => {
      const blocked = versionBlock(file.path);
      if (blocked) return { file: file.path, reason: blocked } satisfies Row;
      const root = parse(file, { language: /\.[cm]?ts$/.test(file.path) ? "typescript" : file.path.endsWith(".json") ? "json" : "tsx" }).root();
      const result = migrateConfig(root);
      commitChanges(result.changes);
      if (result.left) return { file: file.path, reason: result.left } satisfies Row;
      return result.migrated ? ({ file: file.path, migrated: true, to: result.to!, test: result.test! } satisfies Row) : undefined;
    }),
  );

  const rows: Row[] = [...tests.outputs, ...configs.outputs] as Row[];
  const leftForYou = rows.filter((r) => r.reason).map((r) => ({ file: r.file, reason: r.reason! }));

  const swapped = await step("Swap Jest for Vitest in package.json where nothing was left", () => {
    const deps = dependencies();
    const out: string[] = [];
    const left: { file: string; reason: string }[] = [];
    for (const project of jest().findProjects()) {
      const pkg = deps.packages({ all: true }).find((p) => p.dir === project.dir);
      if (!pkg) continue;
      if (project.packageJsonConfig) {
        left.push({ file: pkg.manifest, reason: "Extract package.json Jest configuration manually." });
        continue;
      }
      if (leftForYou.some((l) => under(project.dir, l.file))) continue;
      if (!rows.some((r) => r.migrated && under(project.dir, r.file))) continue;
      const tests = rows.filter((r) => r.test && under(project.dir, dirOf(r.file))).map((r) => r.test!);
      const hadJsdom = !!pkg.declaration("jest-environment-jsdom");
      for (const name of JEST_PACKAGES) if (pkg.declaration(name)) pkg.remove(name);
      const current = pkg.declaration("vitest");
      if (!current) pkg.add("vitest", VITEST, { kind: "dev" });
      else if ((semver.major(current.minVersion() ?? "0.0.0") ?? 0) < 3) pkg.bump("vitest", VITEST);
      if (tests.some((t) => (t.coverage as any)?.provider === "v8") && !pkg.declaration("@vitest/coverage-v8")) pkg.add("@vitest/coverage-v8", VITEST, { kind: "dev" });
      if ((hadJsdom || tests.some((t) => t.environment === "jsdom")) && !pkg.declaration("jsdom")) pkg.add("jsdom", "^26.1.0", { kind: "dev" });
      out.push(project.dir);
    }
    return { updated: out, left };
  });
  const updated = swapped.updated;
  leftForYou.push(...swapped.left);

  if (updated.length) await step(
    "Run vitest in test scripts",
    forEachFile({ include: updated.map((dir) => (dir === "." ? "package.json" : `${dir}/package.json`)), language: "json" }, (file) => {
      const root = parse(file).root();
      const scripts = root.findAll({ rule: { kind: "pair", has: { field: "key", regex: '^"scripts"$' } } })[0]?.field("value");
      if (!scripts) return;
      const edits = [];
      for (const pair of scripts.findAll({ rule: { kind: "pair" } })) {
        const value = pair.field("value");
        if (value?.kind() !== "string") continue;
        const command = JSON.parse(value.text()) as string;
        const next = vitestCommand(command);
        if (next !== command) edits.push(replace(value, JSON.stringify(next)));
      }
      commitChanges(edits);
    }),
  );

  return { migrated: rows.filter((r) => r.migrated).map((r) => r.file), leftForYou, packages: updated };
}

/** `jest` to `vitest run`, `jest --watch` to `vitest`, in a script's commands. */
export function vitestCommand(command: string): string {
  return command
    .replace(/(^|&&|\|\||;)(\s*)(npx\s+)?jest(?=\s|$)/g, "$1$2$3vitest run")
    .replace(/vitest run\s+--watch(All)?\b/g, "vitest")
    .replace(/vitest run(\s+[^&|;\s][^&|;]*?)\s+--watch(All)?\b/g, "vitest$1");
}
