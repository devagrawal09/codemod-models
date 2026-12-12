// codemod run . : moves Mocha 10 test files, with their Chai 4 assertions and
// Sinon 19 stubs, to Vitest 3. Test files first; then, for each package
// declaring Mocha 10 where nothing was left for you, its dependencies, test
// scripts and (when the tests aren't named *.test.* / *.spec.*) a
// vitest.config.mjs whose `include` is Mocha's spec.
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { dependencies, semver } from "codemod/deps";
import { deleteFile, files } from "codemod/files";
import { mocha } from "@codemod-models/mocha-10";
import { chai } from "@codemod-models/chai-4";
import { sinon } from "@codemod-models/sinon-19";
import { vitest } from "@codemod-models/vitest-3";
import { migrateFile, runnerOf } from "./src/index.ts";

const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**"];
const VITEST = "^3.2.4";
const LIBRARIES = ["mocha", "chai", "sinon"] as const;
/** Packages that go with each library. */
const PACKAGES: Record<string, string[]> = { mocha: ["mocha", "@types/mocha"], chai: ["chai", "@types/chai"], sinon: ["sinon", "@types/sinon"] };
/** .mocharc options the move carries to vitest.config (or drops, because Vitest does the same). */
const CONFIG_KEYS = new Set(["spec", "recursive", "extension", "timeout", "ui", "color", "diff"]);

interface Row {
  file: string;
  migrated?: true;
  reason?: string;
  /** The legacy libraries the file still imports or requires after the step. */
  uses?: string[];
}

/** The legacy libraries a file's text imports or requires. */
function usesIn(text: string): string[] {
  return LIBRARIES.filter((lib) => new RegExp(`(?:from\\s*|require\\(\\s*|import\\(\\s*|import\\s+)['"]${lib}(?:/[^'"]*)?['"]`).test(text));
}

/** Why a file's project is off limits: a library it uses declared on another major. Null when it may move. */
function versionBlock(path: string, uses: string[], mochaProject: boolean): string | null {
  const checks: [boolean, () => unknown, RegExp][] = [
    [mochaProject, () => mocha().projectOf(path), /not Mocha 10/],
    [uses.includes("chai"), () => chai().projectOf(path), /not Chai 4/],
    [uses.includes("sinon"), () => sinon().projectOf(path), /not Sinon 19/],
  ];
  for (const [applies, read, wrong] of checks) {
    if (!applies) continue;
    try {
      read();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (wrong.test(message)) return message;
    }
  }
  return null;
}

const under = (dir: string, path: string) => dir === "." || path === dir || path.startsWith(dir + "/");
const join = (dir: string, name: string) => (dir === "." ? name : `${dir}/${name}`);

/** Vitest's default `include`. */
const vitestDefault = (path: string) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(path);

/** `mocha` (with positional specs and `--recursive` only) in a script: the specs, or null when it has other options. */
function scriptSpecs(command: string): { specs: string[]; recursive: boolean } | null {
  const m = /(?:^|&&|\|\||;)\s*(?:npx\s+)?mocha((?:\s+[^&|;\s]+)*)\s*(?:$|&&|\|\||;)/.exec(command);
  if (!m) return { specs: [], recursive: false };
  const specs: string[] = [];
  let recursive = false;
  for (const token of m[1].trim().split(/\s+/).filter(Boolean)) {
    if (token === "--recursive") recursive = true;
    else if (token.startsWith("-")) return null;
    else specs.push(token.replace(/^['"]|['"]$/g, ""));
  }
  return { specs, recursive };
}

/** Mocha's spec as Vitest `include` globs: a directory takes its files (every level with `recursive`). */
function includeOf(specs: string[], recursive: boolean, extensions: string[]): string[] {
  const ext = extensions.map((e) => e.replace(/^\./, ""));
  const files = ext.length === 1 ? `*.${ext[0]}` : `*.{${ext.join(",")}}`;
  return specs.map((s) => {
    const spec = s.replace(/^\.\//, "").replace(/\/$/, "");
    if (/[*?{]/.test(spec) || /\.[cm]?[jt]sx?$/.test(spec)) return spec;
    return `${spec}/${recursive ? "**/" : ""}${files}`;
  });
}

/** `mocha` to `vitest run` (`--watch` to `vitest`), `--recursive` dropped. */
export function vitestCommand(command: string): string {
  return command
    .replace(/(^|&&|\|\||;)(\s*)(npx\s+)?mocha(?=\s|$)/g, "$1$2$3vitest run")
    .replace(/(vitest run[^&|;]*?)\s+--recursive\b/g, "$1")
    .replace(/vitest run\s+(--watch|-w)\b/g, "vitest")
    .replace(/vitest run(\s+[^&|;\s][^&|;]*?)\s+(--watch|-w)\b/g, "vitest$1");
}

export default async function main() {
  const tests = await step(
    "Mocha test files to Vitest",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: [...EXCLUDE, "**/*.d.{ts,mts,cts}", "**/vitest.config.*", "**/vite.config.*", "**/.mocharc.*"] }, (file) => {
      if (!/\b(?:mocha|chai|sinon|describe|context|it|specify|before|after|beforeEach|afterEach)\b/.test(file.text)) return undefined;
      const uses = usesIn(file.text);
      const runner = runnerOf(file.path);
      const blocked = versionBlock(file.path, uses, runner === "mocha");
      if (blocked) return { file: file.path, reason: blocked, uses } satisfies Row;
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const result = migrateFile(root, { runner });
      commitChanges(result.changes);
      if (result.left) return { file: file.path, reason: result.left, uses } satisfies Row;
      if (result.migrated) return { file: file.path, migrated: true } satisfies Row;
      return uses.length ? ({ file: file.path, uses } satisfies Row) : undefined;
    }),
  );
  const rows = tests.outputs as Row[];
  const leftForYou = rows.filter((r) => r.reason).map((r) => ({ file: r.file, reason: r.reason! }));

  const swapped = await step("Swap Mocha, Chai and Sinon for Vitest in package.json where nothing was left", () => {
    const deps = dependencies();
    const mt = mocha();
    const vt = vitest({ checkVersion: false });
    const updated: { dir: string; scripts: boolean }[] = [];
    const left: { file: string; reason: string }[] = [];
    const changes = [];
    for (const project of mt.findProjects()) {
      const pkg = deps.packages({ all: true }).find((p) => p.dir === project.dir);
      if (!pkg) continue;
      if (leftForYou.some((l) => under(project.dir, l.file))) continue;
      const migrated = rows.filter((r) => r.migrated && under(project.dir, r.file));
      if (!migrated.length) continue;
      if (project.packageJsonConfig) {
        left.push({ file: pkg.manifest, reason: 'Move package.json "mocha" options to vitest.config manually.' });
        continue;
      }
      const config = project.configFiles.length ? mt.readConfig(project.configFiles[0]) : null;
      const values = config?.values ?? null;
      if (config && (!values || Object.keys(values).some((k) => !CONFIG_KEYS.has(k)) || (values.ui !== undefined && values.ui !== "bdd"))) {
        left.push({ file: config.file, reason: "Move .mocharc options Vitest has no equivalent for (require, reporter, root hooks...) manually." });
        continue;
      }
      const raw = JSON.parse(files.read(pkg.manifest));
      const testScript = String(raw.scripts?.test ?? "");
      const fromScript = scriptSpecs(testScript);
      if (!fromScript) {
        left.push({ file: pkg.manifest, reason: "Move mocha CLI options in the test script to vitest.config manually." });
        continue;
      }
      // The tests Vitest should find: Mocha's spec, from the config, else the script, else Mocha's default.
      const spec = mt.specOf(project.dir === "." ? "package.json" : `${project.dir}/package.json`);
      const specs = spec.fromConfig ? spec.spec : fromScript.specs.length ? fromScript.specs : spec.spec;
      const test: Record<string, unknown> = {};
      if (migrated.some((r) => !vitestDefault(r.file))) test.include = includeOf(specs, spec.recursive || fromScript.recursive, spec.extension);
      if (typeof values?.timeout === "number") test.testTimeout = values.timeout;
      if (Object.keys(test).length) {
        if (vt.configFileIn(project.dir)) {
          left.push({ file: vt.configFileIn(project.dir)!, reason: `Set ${Object.keys(test).join(", ")} in the existing Vitest/Vite config: ${JSON.stringify(test)}.` });
          continue;
        }
        changes.push(...vt.createConfig(project.dir, test));
      }
      if (config) changes.push(deleteFile(config.file));
      const stillUsed = new Set(rows.filter((r) => !r.migrated && under(project.dir, r.file)).flatMap((r) => r.uses ?? []));
      for (const lib of LIBRARIES) if (!stillUsed.has(lib)) for (const name of PACKAGES[lib]) if (pkg.declaration(name)) pkg.remove(name);
      const current = pkg.declaration("vitest");
      if (!current) pkg.add("vitest", VITEST, { kind: "dev" });
      else if ((semver.major(current.minVersion() ?? "0.0.0") ?? 0) < 3) pkg.bump("vitest", VITEST);
      updated.push({ dir: project.dir, scripts: /\bmocha\b/.test(Object.values(raw.scripts ?? {}).join(" ")) });
    }
    commitChanges(changes);
    return { updated, left };
  });
  leftForYou.push(...swapped.left);
  const withScripts = swapped.updated.filter((u) => u.scripts).map((u) => join(u.dir, "package.json"));

  if (withScripts.length) await step(
    "Run vitest in test scripts",
    forEachFile({ include: withScripts, language: "json" }, (file) => {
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

  return { migrated: rows.filter((r) => r.migrated).map((r) => r.file), leftForYou, packages: swapped.updated.map((u) => u.dir) };
}
