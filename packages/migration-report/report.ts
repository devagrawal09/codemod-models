export { probeScript } from "./probe.generated.ts";

export type Status = "refused" | "migrated" | "planned";
export type Bucket = "app-specific" | "not-yet-supported" | "verify";
export type Severity = "blocks-migration" | "breaks-build" | "changes-behavior" | "review";
export type Location = { file: string; line?: number; route?: string };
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
  next: string;
  verify: string;
  appChange?: string;
  workflowChange?: WorkflowChange;
  smallerChange?: "app" | "workflow";
  rerunInstructions?: string;
  rerun: boolean;
};
export type ReportIssue = Omit<Issue, "rerun" | "rerunInstructions"> & {
  rerun: { supported: boolean; instructions: string };
};
export type Route = { route: string; locations?: string[]; samples: string[] };
export type Check = { id: string; status: "passed" | "failed" | "unavailable"; reason?: string };
export type ReportInput = {
  workflow: string;
  status: Status;
  issues: readonly Issue[];
  routes?: readonly Route[];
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
export function isProbeSample(sample: string): boolean {
  return sample.startsWith("/") && !sample.startsWith("//") && !/[\\#?\u0000-\u0020]/.test(sample) &&
    !sample.split("/").some(part => /^(?:(?:%2e)|\.){1,2}$/i.test(part));
}
/** A synthetic URL is a starting point, not proof that the app has data at that URL. */
export function sampleRoute(pattern: string): string[] {
  const sample = pattern.split("/").map((segment, i) => {
    if (!i) return segment;
    if (/^\[\[\.\.\.[\w-]+\]\]$/.test(segment) || /^:[\w-]+[?*]$/.test(segment)) return null;
    if (/^\[(?:\.\.\.)?[\w-]+\]$/.test(segment) || /^:[\w-]+[+]?$/i.test(segment) ||
      /^\$[\w-]*$/.test(segment) || segment === "*") return "codemod-sample";
    return segment;
  }).filter(segment => segment !== null).join("/") || "/";
  return isProbeSample(sample) && !/[{}:[\]*$]/.test(sample) ? [sample] : [];
}
/** Only pass safe messages and relative paths from a known check. Never pass raw process output or env. */
export function buildReport(input: ReportInput) {
  const issueGroups = new Map<string, Issue[]>();
  for (const issue of input.issues) {
    const existing = issueGroups.get(issue.id) ?? [];
    existing.push(issue);
    issueGroups.set(issue.id, existing);
  }
  const issues = [...issueGroups.entries()].sort(([a], [b]) => cmp(a, b)).map(([id, group]): ReportIssue => {
    const worst = group.reduce<number>((current, item) => Math.min(current, severities.indexOf(item.severity)), severities.length);
    const buckets: readonly Bucket[] = ["app-specific", "not-yet-supported", "verify"];
    const bucket = buckets.find(value => group.some(item => item.bucket === value)) ?? "verify";
    const occurrences = new Map<string, Location>();
    for (const issue of group) for (const loc of issue.locations) {
      if (!relativeFile(loc.file)) continue;
      const location: Location = { file: loc.file };
      if (loc.line && Number.isSafeInteger(loc.line) && loc.line > 0) location.line = loc.line;
      if (loc.route) location.route = clean(loc.route);
      occurrences.set(JSON.stringify(location), location);
    }
    const describe = (key: "done" | "next" | "verify") => distinct(group.map(item => clean(item[key])).filter(Boolean)).join("\n");
    const appChange = distinct(group.map(item => clean(item.appChange ?? "")).filter(Boolean)).join("\n");
    const workflowPlans = group.flatMap(item => item.workflowChange ? [item.workflowChange] : []);
    const merge = (key: Exclude<keyof WorkflowChange, "gates">) =>
      distinct(workflowPlans.map(plan => clean(plan[key])).filter(Boolean)).join("\n");
    const smaller = distinct(group.flatMap(item => item.smallerChange ? [item.smallerChange] : []))[0];
    const recommendations = group.flatMap(item => item.smallerChange ? [item.smallerChange] : []);
    const rerun = group.every(item => item.rerun);
    const instructions = distinct(group.map(item => clean(item.rerunInstructions ?? "")).filter(Boolean)).join("\n");
    return {
      id, bucket, severity: severities[worst] ?? "review",
      locations: [...occurrences.values()].sort((a, b) => cmp(a.file, b.file) || (a.line ?? 0) - (b.line ?? 0) || cmp(a.route ?? "", b.route ?? "")),
      done: describe("done"), next: describe("next"), verify: describe("verify"),
      ...(appChange ? { appChange } : {}),
      ...(workflowPlans.length ? { workflowChange: {
        step: merge("step"), file: merge("file"), extensionPoint: merge("extensionPoint"),
        model: merge("model"), fact: merge("fact"), recognize: merge("recognize"), emit: merge("emit"),
        parity: merge("parity"), fixture: merge("fixture"),
        gates: distinct(workflowPlans.flatMap(plan => plan.gates.map(clean).filter(Boolean))),
      } } : {}),
      ...(appChange && workflowPlans.length && (smaller === "app" || smaller === "workflow") &&
          recommendations.every(item => item === smaller) ? { smallerChange: smaller } : {}),
      rerun: {
        supported: rerun,
        instructions: instructions || (input.status === "refused"
          ? "Apply the stated change to the source app or workflow, then run the same workflow again. A refusal has applied no source edits."
          : rerun ? "Re-run the workflow in its documented resume or idempotent mode, not by editing generated files."
          : "Do not hand-edit generated files. Re-run the patched workflow on the original source when the existing migration does not support incremental resume."),
      },
    };
  });
  const routeGroups = new Map<string, Route>();
  for (const entry of input.routes ?? []) {
    const route = clean(entry.route);
    const prior = routeGroups.get(route);
    routeGroups.set(route, {
      route,
      locations: distinct([...(prior?.locations ?? []), ...(entry.locations ?? []).filter(relativeFile)]),
      samples: distinct([...(prior?.samples ?? []), ...entry.samples.filter(isProbeSample)]),
    });
  }
  const checks = (input.checks ?? []).map(item => ({ id: item.id, status: item.status, ...(item.reason ? { reason: clean(item.reason) } : {}) }));
  return {
    schemaVersion: "1.0" as const, workflow: input.workflow, status: input.status, issues,
    routes: [...routeGroups.values()].sort((a, b) => cmp(a.route, b.route)),
    checks: [...new Map(checks.map(item => [JSON.stringify(item), item])).values()]
      .sort((a, b) => cmp(a.id, b.id) || cmp(a.status, b.status) || cmp(a.reason ?? "", b.reason ?? "")),
  };
}
export type MigrationReport = ReturnType<typeof buildReport>;
export function renderReport(report: MigrationReport): string {
  const markdown = (value: string) => clean(value).replace(/[&<>`]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "`": "&#96;" })[char] ?? char);
  const lines = [
    "# Migration report",
    "",
    `**${markdown(report.workflow)}**: ${report.status}. ${report.issues.length} issue kinds; ${report.routes.length} route patterns.`,
    "",
  ];
  for (const severity of severities) {
    const issues = report.issues.filter(issue => issue.severity === severity);
    if (!issues.length) continue;
    lines.push(`## ${severity}`, "");
    for (const issue of issues) {
      const first = issue.locations[0];
      const where = first ? `; first: \`${markdown(first.file)}${first.line ? ":" + first.line : ""}\`` : "";
      lines.push(`- **${markdown(issue.id)}** (${issue.bucket}, ${issue.locations.length} locations${where}): ${markdown(issue.next)}`);
    }
    lines.push("");
  }
  const unavailable = report.checks.filter(check => check.status === "unavailable");
  if (unavailable.length) {
    lines.push("## Checks not run", "");
    for (const check of unavailable) lines.push(`- ${markdown(check.id)}: ${markdown(check.reason ?? "Missing prerequisite.")}`);
    lines.push("");
  }
  lines.push("See `report.json` for every location, completed work, and verification steps.",
    "", "Compare running source and target builds with `node probe.mjs report.json http://127.0.0.1:3000 http://127.0.0.1:3001`.", "");
  return lines.join("\n");
}
