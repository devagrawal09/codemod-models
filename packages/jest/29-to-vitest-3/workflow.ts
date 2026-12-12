// codemod run . : moves Jest 29 tests and static configs to Vitest 3.
// Review project-wide hazards first, then migrate sources while the Jest
// config still marks the project. Finally convert configs and swap deps/scripts.
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { dependencies, semver } from "codemod/deps";
import { files } from "codemod/files";
import { jest } from "@codemod-models/jest-29";
import { vitest } from "@codemod-models/vitest-3";
import { convertOptions, migrateConfig, migrateFile, runnerOf } from "./src/index.ts";
import { reviewCommand } from "./src/scripts.ts";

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

interface Plan {
  dir: string;
  coverage: boolean;
  blocked: { file: string; reason: string } | null;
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
  // Check project-wide hazards before changing test sources or removing old configs.
  const plans = await step("Review Jest scripts, snapshots and automatic mocks", () => {
    const snapshots = files.list("**/*.snap").filter((path) => !/(?:^|\/)(?:node_modules|dist|build|vendor)\//.test(path));
    const vt = vitest({ checkVersion: false });
    return jest().findProjects().flatMap<Plan>((project) => {
      if (!project.manifest) return [];
      const { manifest, dir, configFiles, packageJsonConfig } = project;
      const left = (file: string, reason: string) => ({ dir, coverage: false, blocked: { file, reason } });
      if (packageJsonConfig) return [left(manifest, "Extract package.json Jest configuration manually.")];
      if (runnerOf(manifest) === "other") return [left(manifest, "Review Jest dependencies in a package using another default runner.")];
      const prefix = dir === "." ? "" : `${dir}/`;
      if (files.list(prefix + "__mocks__/**/*").length)
        return [left(prefix + "__mocks__", "Review Jest's automatic manual mocks; Vitest 3 needs explicit vi.mock calls.")];
      const snapshot = snapshots.find((path) => under(dir, path) && files.read(path).includes("[MockFunction]"));
      if (snapshot) return [left(snapshot, "Review snapshots of mocks: Vitest 3 prints unnamed mock functions differently.")];
      const manifestJson = JSON.parse(files.read(manifest));
      let coverage = false;
      for (const [name, command] of Object.entries(manifestJson.scripts ?? {})) {
        if (typeof command !== "string") continue;
        const review = reviewCommand(command);
        if (review.reason) return [left(manifest, `Script ${JSON.stringify(name)}: ${review.reason}`)];
        coverage ||= review.coverage;
      }
      if (!configFiles.length) {
        const existing = vt.configFileIn(dir);
        if (existing) return [left(existing, "Merge Jest defaults into the existing Vitest/Vite config manually.")];
      }
      return [{ dir, coverage, blocked: null }];
    }).sort((a, b) => b.dir.length - a.dir.length);
  });

  const tests = await step(
    "Jest test files to Vitest",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: [...EXCLUDE, "**/*.d.{ts,mts,cts}", "**/jest.config.*", "**/vitest.config.*", "**/vite.config.*"] }, (file) => {
      // Globals-only tests and hooks can be incompatible even without `jest.*`.
      if (!/\b(jest|test|it|fit|xit|xtest|beforeAll|afterAll|beforeEach|afterEach|mockReset|mockRestore)\b|\[MockFunction\]/.test(file.text) ||
        plans.find((plan) => under(plan.dir, file.path))?.blocked) return undefined;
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
      if (plans.find((plan) => under(plan.dir, file.path))?.blocked) return undefined;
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
  const leftForYou = [
    ...plans.flatMap((p) => p.blocked ? [p.blocked] : []),
    ...rows.filter((r) => r.reason).map((r) => ({ file: r.file, reason: r.reason! })),
    ...[...tests.failures, ...configs.failures].map((f) => ({ file: f.path, reason: `Could not migrate: ${f.error}` })),
  ];

  const updated = await step("Swap Jest for Vitest in package.json where nothing was left", () => {
    const deps = dependencies();
    const out: string[] = [];
    const vt = vitest({ checkVersion: false });
    for (const project of jest().findProjects()) {
      const pkg = deps.packages({ all: true }).find((p) => p.dir === project.dir);
      if (!pkg) continue;
      const plan = plans.find((p) => p.dir === project.dir);
      if (!plan || plan.blocked) continue;
      if (leftForYou.some((l) => under(project.dir, l.file))) continue;
      const test = rows.find((r) => r.test && project.dir === dirOf(r.file))?.test;
      if (!test) commitChanges(vt.createConfig(project.dir, convertOptions({})));
      const hadJsdom = !!pkg.declaration("jest-environment-jsdom");
      for (const name of JEST_PACKAGES) if (pkg.declaration(name)) pkg.remove(name);
      const current = pkg.declaration("vitest");
      const major = semver.major(current?.minVersion() ?? "0.0.0") ?? 0;
      if (!current) pkg.add("vitest", VITEST, { kind: "dev" });
      else if (major < 3) pkg.bump("vitest", VITEST);
      const coverage = test?.coverage as { enabled?: boolean; provider?: string } | undefined;
      if ((plan.coverage || coverage?.enabled || coverage?.provider === "v8") && !pkg.declaration("@vitest/coverage-v8"))
        pkg.add("@vitest/coverage-v8", current && major === 3 ? current.range : VITEST, { kind: "dev" });
      if ((hadJsdom || test?.environment === "jsdom") && !pkg.declaration("jsdom")) pkg.add("jsdom", "^26.1.0", { kind: "dev" });
      out.push(project.dir);
    }
    return out;
  });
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
  return reviewCommand(command).command;
}
