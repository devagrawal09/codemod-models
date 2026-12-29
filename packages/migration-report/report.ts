export type Status = "refused" | "migrated" | "planned";
export type Bucket = "app-specific" | "not-yet-supported" | "verify";
export type Severity = "blocks-migration" | "breaks-build" | "changes-behavior" | "review";
export type Location = { file: string; line?: number; route?: string };
export type Option = { kind: "app" | "workflow" | "param"; what: string; where: string; tradeoffs: string[] };
export type WorkflowChange = {
  step: string;
  file: string;
  extensionPoint: string;
  model: string;
  fact: string;
  recognize: string;
  emit: string;
  parity: string;
  fixture: string;
  gates: string[];
};
export type Issue = {
  id: string;
  bucket: Bucket;
  severity: Severity;
  locations: Location[];
  done: string;
  options: Option[];
  verify: string;
  rerun: { behavior: string };
};
export type Check = { id: string; status: "passed" | "failed" | "unavailable"; reason?: string };
export type Source = { marker?: string; commit?: string };
export type ReportInput = {
  workflow: string;
  status: Status;
  issues: readonly Issue[];
  source?: Source;
  checks?: readonly Check[];
};
const severities = ["blocks-migration", "breaks-build", "changes-behavior", "review"] as const;
const cmp = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const distinct = (xs: readonly string[]) => [...new Set(xs)].sort(cmp);
const clean = (value: string) => value.replace(/[\r\n\t]+/g, " ").trim();
const pathParts = (path: string) => path.split("/");
function relativeFile(path: string): boolean {
  return path.length > 0 && !/^(?:\/|[A-Za-z]:)/.test(path) && !/[\\\u0000-\u001f]/.test(path) &&
    pathParts(path).every(part => part !== "" && part !== "." && part !== "..");
}
/** Extra reports may create only a JSON sidecar in the selected workspace, not overwrite source. */
export function reportDestination(path: unknown): string | null {
  return typeof path === "string" && relativeFile(path) && /(?:^|\/)\.?[^/]+\.json$/i.test(path)
    && !pathParts(path).some(part => part === ".git" || part === "node_modules") ? path : null;
}
/** Preserve a proved extension location and its acceptance constraints as facts. */
export function workflowOption(change: WorkflowChange): Option {
  return {
    kind: "workflow",
    what: `Recognize: ${change.recognize} Target: ${change.emit}`,
    where: `EXTENDING.md → ${change.step} → ${change.file} (${change.extensionPoint}); model ${change.model}: ${change.fact}`,
    tradeoffs: [
      `Parity boundary: ${change.parity}`,
      `Scope of proof: ${change.fixture}`,
      ...change.gates.map(gate => `Gate: ${gate}`),
    ],
  };
}
/** Inputs are curated facts from the adapter. Do not pass raw shell output, env, or copied source. */
export function buildReport(input: ReportInput) {
  const groups = new Map<string, Issue[]>();
  for (const issue of input.issues) {
    const found = groups.get(issue.id) ?? [];
    found.push(issue);
    groups.set(issue.id, found);
  }
  const issues = [...groups.entries()].sort(([a], [b]) => cmp(a, b)).map(([id, group]): Issue => {
    const worst = group.reduce<number>((current, issue) => Math.min(current, severities.indexOf(issue.severity)), severities.length);
    const buckets: readonly Bucket[] = ["app-specific", "not-yet-supported", "verify"];
    const bucket = buckets.find(value => group.some(item => item.bucket === value)) ?? "verify";
    const locations = new Map<string, Location>();
    const options = new Map<string, Option>();
    for (const issue of group) {
      for (const loc of issue.locations) {
        if (!relativeFile(loc.file)) continue;
        const location: Location = { file: loc.file };
        if (loc.line && Number.isSafeInteger(loc.line) && loc.line > 0) location.line = loc.line;
        if (loc.route) location.route = clean(loc.route);
        locations.set(JSON.stringify(location), location);
      }
      for (const option of issue.options) {
        if (!["app", "workflow", "param"].includes(option.kind)) continue;
        const what = clean(option.what), where = clean(option.where);
        if (!what || !where) continue;
        const key = JSON.stringify([option.kind, what, where]);
        options.set(key, { kind: option.kind, what, where, tradeoffs: distinct([
          ...(options.get(key)?.tradeoffs ?? []), ...option.tradeoffs.map(clean).filter(Boolean),
        ]) });
      }
    }
    const text = (key: "done" | "verify") => distinct(group.map(issue => clean(issue[key])).filter(Boolean)).join("\n");
    return {
      id, bucket, severity: severities[worst] ?? "review",
      locations: [...locations.values()].sort((a, b) => cmp(a.file, b.file) || (a.line ?? 0) - (b.line ?? 0) || cmp(a.route ?? "", b.route ?? "")),
      done: text("done"),
      // Alphabetical order is for stable diffs, not a preference or ranking.
      options: [...options.entries()].sort(([a], [b]) => cmp(a, b)).map(([, option]) => option),
      verify: text("verify"),
      rerun: { behavior: distinct(group.map(issue => clean(issue.rerun.behavior)).filter(Boolean)).join("\n") },
    };
  });
  const checks = (input.checks ?? []).map(item => ({ id: item.id, status: item.status, ...(item.reason ? { reason: clean(item.reason) } : {}) }));
  const source: Source = {};
  if (input.source?.marker && relativeFile(input.source.marker)) source.marker = input.source.marker;
  if (input.source?.commit && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(input.source.commit)) source.commit = input.source.commit;
  return {
    schemaVersion: "2.0" as const, workflow: input.workflow, status: input.status,
    ...(source.marker || source.commit ? { source } : {}),
    issues,
    checks: [...new Map(checks.map(item => [JSON.stringify(item), item])).values()]
      .sort((a, b) => cmp(a.id, b.id) || cmp(a.status, b.status) || cmp(a.reason ?? "", b.reason ?? "")),
  };
}
export type MigrationReport = ReturnType<typeof buildReport>;
export function renderReport(report: MigrationReport): string {
  // Text as Markdown shows it and as Prettier leaves it: a path like __tests__/a.ts would read as bold (and be
  // rewritten to **tests**), a run of spaces would be joined. An underscore inside a word is only a character.
  const html = (value: string) => clean(value).replace(/[&<>`]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "`": "&#96;" })[char] ?? char);
  const md = (value: string) => html(value).replace(/ {2,}/g, " ")
    .replace(/[*_]/g, (char, at: number, text: string) =>
      char === "_" && /[A-Za-z0-9]/.test(text.charAt(at - 1)) && /[A-Za-z0-9]/.test(text.charAt(at + 1)) ? char : `\\${char}`);
  const lines = ["# Migration report", "",
    `**${md(report.workflow)}**: ${report.status}. ${report.issues.length} issue kinds.`, ""];
  if (report.source?.commit) lines.push(`Source commit: \`${report.source.commit}\`.`, "");
  if (report.source?.marker) lines.push(`Marker: \`${html(report.source.marker)}\`.`, "");
  for (const severity of severities) {
    const issues = report.issues.filter(issue => issue.severity === severity);
    if (!issues.length) continue;
    lines.push(`## ${severity}`, "");
    for (const issue of issues) {
      lines.push(`- **${md(issue.id)}** (${issue.bucket}; ${issue.locations.length} locations). ${md(issue.done)}`);
      for (const option of issue.options) lines.push(`  - **${option.kind}**: ${md(option.what)} Where: ${md(option.where)}${option.tradeoffs.length ? ` Tradeoffs: ${md(option.tradeoffs.join("; "))}` : ""}`);
      if (issue.verify) lines.push(`  - Verification: ${md(issue.verify)}`);
      if (issue.rerun.behavior) lines.push(`  - Rerun: ${md(issue.rerun.behavior)}`);
    }
    lines.push("");
  }
  const unavailable = report.checks.filter(check => check.status === "unavailable");
  if (unavailable.length) {
    lines.push("## Checks not run", "");
    for (const check of unavailable) lines.push(`- ${md(check.id)}: ${md(check.reason ?? "Prerequisite unavailable.")}`);
    lines.push("");
  }
  lines.push("See `report.json` for the complete locations and check results.", "");
  return lines.join("\n");
}
