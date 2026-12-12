// codemod run . : moves Enzyme 3 tests to @testing-library/react 16. Test
// files first (setup-only files are held back); then, for each package
// declaring Enzyme 3 where nothing was left for you and React is 18 or
// later, its dependencies; then its setup files lose their Enzyme
// configuration (elsewhere they get the TODO line).
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { dependencies, semver } from "codemod/deps";
import { enzyme } from "@codemod-models/enzyme-3";
import { flagFile, migrateFile, stripSetup } from "./src/index.ts";

const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.{ts,mts,cts}"];
const RTL = "^16.3.0";
const DOM = "^10.4.0";

interface Row {
  file: string;
  migrated?: true;
  reason?: string;
  setup?: true;
}

/** Why a file's project is off limits: declared on another Enzyme major. Null when it may move. */
function versionBlock(path: string): string | null {
  try {
    enzyme().projectOf(path);
    return null;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return /not Enzyme 3/.test(message) ? message : null;
  }
}

const under = (dir: string, path: string) => dir === "." || path === dir || path.startsWith(dir + "/");
const languageOf = (path: string) => (/\.(ts|mts|cts)$/.test(path) ? "typescript" : "tsx");

export default async function main() {
  const tests = await step(
    "Enzyme test files to Testing Library",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: EXCLUDE }, (file) => {
      if (!/enzyme/.test(file.text)) return undefined;
      const blocked = versionBlock(file.path);
      if (blocked) return { file: file.path, reason: blocked } satisfies Row;
      const result = migrateFile(parse(file, { language: languageOf(file.path) }).root(), { setupFiles: "skip" });
      if (result.setupOnly) return { file: file.path, setup: true } satisfies Row;
      commitChanges(result.changes);
      if (result.left) return { file: file.path, reason: result.left } satisfies Row;
      return result.migrated ? ({ file: file.path, migrated: true } satisfies Row) : undefined;
    }),
  );
  const rows = tests.outputs as Row[];
  const leftForYou = rows.filter((r) => r.reason).map((r) => ({ file: r.file, reason: r.reason! }));

  const swapped = await step("Swap Enzyme for Testing Library in package.json where nothing was left", () => {
    const deps = dependencies();
    const updated: string[] = [];
    const left: { file: string; reason: string }[] = [];
    for (const project of enzyme().findProjects()) {
      const pkg = deps.packages({ all: true }).find((p) => p.dir === project.dir);
      if (!pkg) continue;
      if (leftForYou.some((l) => under(project.dir, l.file))) continue;
      if (!rows.some((r) => r.migrated && under(project.dir, r.file))) continue;
      const react = pkg.declaration("react")?.minVersion() ?? null;
      if (!react || (semver.major(react) ?? 0) < 18) {
        left.push({ file: pkg.manifest, reason: `@testing-library/react 16 needs React 18 or later (declared: ${pkg.declaration("react")?.range ?? "none"}); add @testing-library/react 12 for React 16 or 17, then remove Enzyme.` });
        continue;
      }
      for (const name of ["enzyme", ...project.adapters.map((a) => a.name), ...project.companions]) if (pkg.declaration(name)) pkg.remove(name);
      const current = pkg.declaration("@testing-library/react");
      if (!current) pkg.add("@testing-library/react", RTL, { kind: "dev" });
      else if ((semver.major(current.minVersion() ?? "0.0.0") ?? 0) < 16) pkg.bump("@testing-library/react", RTL);
      if (!pkg.declaration("@testing-library/dom")) pkg.add("@testing-library/dom", DOM, { kind: "dev" });
      updated.push(project.dir);
    }
    return { updated, left };
  });
  leftForYou.push(...swapped.left);

  const setups = rows.filter((r) => r.setup).map((r) => r.file);
  const stripped = setups.length
    ? await step(
        "Enzyme setup files",
        forEachFile({ include: setups }, (file) => {
          const root = parse(file, { language: languageOf(file.path) }).root();
          const project = enzyme({ checkVersion: false }).projectOf(file.path);
          if (swapped.updated.includes(project.dir)) {
            commitChanges(stripSetup(root));
            return { file: file.path, stripped: true };
          }
          commitChanges(flagFile(root));
          return { file: file.path, stripped: false };
        }),
      )
    : { outputs: [] as { file: string; stripped: boolean }[] };
  for (const s of stripped.outputs) if (!s.stripped) leftForYou.push({ file: s.file, reason: "Enzyme setup stays while tests still use Enzyme." });

  return {
    migrated: rows.filter((r) => r.migrated).map((r) => r.file),
    setupFiles: stripped.outputs.filter((s) => s.stripped).map((s) => s.file),
    leftForYou,
    packages: swapped.updated,
  };
}
