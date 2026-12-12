/**
 * codemod run . : lists, per package, what blocks its CommonJS files from going ESM (dynamic, conditional,
 * late and JSON requires, `require.cache`/`main`/`resolve`, `module` uses, computed or repeated exports,
 * `__dirname` writes, mixed syntax, sloppy `this`...) with file and line, and the require cycles among them.
 * Built only on @codemod-models/js-modules-1. Edits nothing.
 */
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { findCycles, findHazards, moduleKindOf, type HazardKind } from "@codemod-models/js-modules-1";

const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/.git/**", "**/*.d.ts", "**/*.d.mts", "**/*.d.cts"];

/**
 * Hazards that leave a file needing more than syntax changes. The rest (`late-require`, `nested-require`,
 * `json-require`, `require-resolve`, `exports-read`) have a known ESM form and are listed as `notes`.
 */
const BLOCKERS = new Set<HazardKind>([
  "mixed-syntax", "dynamic-require", "conditional-require", "require-cache", "require-main", "require-extensions", "require-value",
  "module-member", "module-value", "computed-export", "export-reassigned", "default-and-named", "nested-export", "defined-export",
  "dirname-write", "top-level-this", "sloppy-this", "top-level-return", "top-level-arguments", "with-statement", "delete-identifier",
]);

export interface FileRow {
  file: string;
  packageJson: string | null;
  /** How Node loads it today, and why (`extension`, `package-type`, `syntax-detection`, `default`). */
  kind: "esm" | "commonjs";
  source: string;
  blockers: { kind: HazardKind; line: number }[];
  notes: { kind: HazardKind; line: number }[];
}

export interface PackageRow {
  packageJson: string | null;
  /** CommonJS files (by syntax or by how Node loads them). */
  files: number;
  /** Files with no blockers. */
  ready: number;
  blocked: number;
  /** Each blocker's count. */
  blockers: Record<string, number>;
}

export default async function main() {
  const scanned = await step(
    "Find what blocks each CommonJS file",
    forEachFile({ include: ["**/*.{js,jsx,cjs,mjs,ts,tsx,cts}"], exclude: EXCLUDE }, (file) => {
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const kind = moduleKindOf(root, file.path);
      if (!kind.syntax.commonjs) return undefined;
      const hazards = findHazards(root).map((h) => ({ kind: h.kind, line: h.line }));
      return {
        file: file.path,
        packageJson: kind.packageJson,
        kind: kind.kind,
        source: kind.source,
        blockers: hazards.filter((h) => BLOCKERS.has(h.kind)),
        notes: hazards.filter((h) => !BLOCKERS.has(h.kind)),
      } satisfies FileRow;
    }),
  );
  const files: FileRow[] = scanned.outputs.filter((o) => !!o).map((o) => ({ ...o!, blockers: [...o!.blockers], notes: [...o!.notes] })).sort((a, b) => a.file.localeCompare(b.file));
  const cycles = await step("Find require cycles among them", () => findCycles(files.map((f) => f.file)));

  const packages = new Map<string, PackageRow>();
  for (const f of files) {
    const id = f.packageJson ?? "";
    const row = packages.get(id) ?? { packageJson: f.packageJson, files: 0, ready: 0, blocked: 0, blockers: {} };
    row.files++;
    if (f.blockers.length) row.blocked++;
    else row.ready++;
    for (const b of f.blockers) row.blockers[b.kind] = (row.blockers[b.kind] ?? 0) + 1;
    packages.set(id, row);
  }
  return {
    files,
    cycles: cycles.map((c) => [...c]),
    packages: [...packages.values()].sort((a, b) => (a.packageJson ?? "").localeCompare(b.packageJson ?? "")),
  };
}
