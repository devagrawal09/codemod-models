/**
 * Checks the design rules of codemod-models: run it on the repo's root.
 *
 * ```sh
 * codemod workflow run -w tools/check-models/workflow.ts -t . --no-interactive
 * codemod workflow run -w tools/check-models/workflow.ts -t . --param fix=imports
 * codemod workflow run -w tools/check-models/workflow.ts -t . --param fix=imports,comments
 * ```
 *
 * Each violation is `file:line  rule  message`. The run fails when any is
 * left. `fix=imports` rewrites imports to the 2.1 module layout and
 * `fix=comments` deletes non-TSDoc comments; both are off by default. The
 * "Report" step's result holds the findings and notes as JSON.
 */
import { fail, forEachFile, step } from "codemod/workflow";
import type { Finding } from "./rules/common.ts";
import { cycles, type PackageEdge } from "./rules/cycles.ts";
import { dockerLogicElsewhere, findPackages, manifestEdges, noHelperFiles } from "./rules/layout.ts";
import { packageOf } from "./rules/packages.ts";
import { weighEvidence } from "./rules/evidence.ts";
import { scanFile, type ScanFinding } from "./scan.ts";

type Params = { fix?: string };

/** Sort findings by file, line and rule, for a stable report. */
const byPlace = (a: Finding, b: Finding) => a.file.localeCompare(b.file) || a.line - b.line || a.rule.localeCompare(b.rule);

export default async function main({ params }: { params: Params }) {
  const fixes = String(params.fix ?? "").split(",").map((s) => s.trim());
  const fixImports = fixes.includes("imports");
  const fixComments = fixes.includes("comments");

  const layout = await step("Find packages", () => {
    const found = findPackages();
    const manifest = manifestEdges(found.packages);
    return { ...found, ...manifest, dockerElsewhere: dockerLogicElsewhere(found.packages) };
  });
  const packages = layout.packages;
  const helpers = await step("no-helper-files", () => noHelperFiles(packages));

  const scanned = await step(
    "Scan sources",
    forEachFile(
      { include: ["packages/**/*.ts", "packages/**/*.mts", "packages/**/*.tsx"], exclude: ["**/node_modules/**", "**/fixtures/**", "**/*.d.ts"] },
      (file) => scanFile(file, { packages, fixImports, fixComments }),
    ),
  );

  const importEdges: PackageEdge[] = [];
  for (const result of scanned.outputs) {
    const from = packageOf(result.path, packages)?.dir;
    if (!from) continue;
    for (const ref of result.modelImports) {
      const name = ref.specifier.split("/").slice(0, 2).join("/");
      const to = layout.names[name];
      if (to && to !== from) importEdges.push({ from, to, file: result.path, line: ref.line, via: "import" });
    }
  }
  const cycleFindings = [...cycles(importEdges), ...cycles(layout.edges)];

  const notes: string[] = [...layout.configErrors];
  if (!Object.values(packages).some((p) => p.framework === "docker" && p.kind !== "workflow")) {
    notes.push("docker-knows-no-framework: no docker model yet; the rule did nothing" + (layout.dockerElsewhere.length ? ` (Docker code today: ${layout.dockerElsewhere.join(", ")})` : ""));
  }
  for (const result of scanned.outputs) notes.push(...result.notes);
  for (const result of scanned.outputs) if (result.fixError) notes.push(`fix skipped in ${result.path}: ${result.fixError}`);
  if (scanned.failures?.length) for (const f of scanned.failures) notes.push(`scan failed: ${JSON.stringify(f).slice(0, 300)}`);

  const weighed = weighEvidence([...helpers, ...cycleFindings, ...layout.findings, ...scanned.outputs.flatMap((r) => r.findings)] as ScanFinding[], packages);
  if (weighed.dropped.length) {
    notes.push(`model-knows-only-itself: ${weighed.dropped.length} weak hit(s) dropped, with no strong evidence in their package: ${weighed.dropped.map((f) => `${f.file}:${f.line}`).join(", ")}`);
  }
  const seen = new Set<string>();
  const all: ScanFinding[] = weighed.kept.sort(byPlace).filter((f) => {
    const key = `${f.file}:${f.line} ${f.rule} ${f.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const violations = all.filter((f) => !f.fixed);
  const fixed = all.filter((f) => f.fixed);
  const byRule: Record<string, number> = {};
  for (const f of violations) byRule[f.rule] = (byRule[f.rule] ?? 0) + 1;

  const report = await step("Report", () => ({
    violations,
    fixed: fixed.length,
    byRule,
    notes,
    graph: { importEdges: importEdges.length, manifestEdges: layout.edges.length, packages: Object.keys(packages).length },
    packages: Object.fromEntries(
      Object.values(packages).map((p) => [p.dir, `${p.kind}${p.framework ? ` ${p.framework}` : ""} (${p.kindFrom})${p.builtOn.length ? `, builtOn ${p.builtOn.join("+")} (${p.builtOnFrom})` : ""}`]),
    ),
  }));
  if (report.violations.length) {
    const lines = report.violations.map((f) => `${f.file}:${f.line}  ${f.rule}  ${f.message}`);
    fail(`${report.violations.length} design-rule violation(s)\n${lines.join("\n")}${notes.length ? `\nnotes:\n${notes.join("\n")}` : ""}`);
  }
  return report;
}
