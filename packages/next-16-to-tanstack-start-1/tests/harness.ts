// Runs the package's workflow on an inline Next.js 16 app, as `codemod workflow run` does.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow as runCodemodWorkflow, type FileTree, type RunWorkflowOptions } from "codemod/testing";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));

/** Set by tests/tools/lint-generated.mjs: where every run's generated files are kept for its lint and format check. */
const GENERATED_OUTPUT_DIR = process.env.NEXT_START_GENERATED_OUTPUT_DIR;

/**
 * Keep what a run generated: the files its marker lists as created (routes, stand-ins, config), the marker and
 * the report. One directory per distinct file text and extension, holding the file at its path in the app, so
 * the stand-ins every fixture gets are kept once. Files the migration edited in place are the fixture's own code.
 */
function keepGenerated(changes: Record<string, string | null>, target: unknown): void {
  if (!GENERATED_OUTPUT_DIR) return;
  const marker = Object.keys(changes).find((path) => /(^|\/)src\/start\/migration\.json$/.test(path));
  if (!marker || typeof changes[marker] !== "string") return;
  let created: unknown;
  let changed: unknown;
  try {
    ({ created, changed } = JSON.parse(changes[marker]));
  } catch {
    return;
  }
  if (!Array.isArray(created)) return;
  const beside = (name: string) => marker.replace(/migration\.json$/, name);
  // A file the run wrote that its marker doesn't list is one the format step never gives the app's formatter
  // (and one the migration doesn't own). Kept by name for the gate to report: it has no formatted text to check.
  if (typeof target === "object" && target !== null) {
    const listed = new Set([...created, ...(Array.isArray(changed) ? changed : []), marker, beside("report.json"), beside("REPORT.md")]);
    for (const [path, text] of Object.entries(changes)) {
      if (typeof text !== "string" || listed.has(path) || Object.hasOwn(target, path)) continue;
      const kept = join(GENERATED_OUTPUT_DIR, `${createHash("sha256").update(path).digest("hex").slice(0, 20)}.unlisted`);
      mkdirSync(GENERATED_OUTPUT_DIR, { recursive: true });
      if (!existsSync(kept)) writeFileSync(kept, path);
    }
  }
  for (const path of new Set([...created, marker, beside("report.json"), beside("REPORT.md")])) {
    const text = typeof path === "string" ? changes[path] : null;
    const extension = typeof path === "string" ? /\.(?:[cm]?[jt]sx?|json|md)$/.exec(path)?.[0] : undefined;
    if (typeof text !== "string" || !extension) continue;
    const kept = join(GENERATED_OUTPUT_DIR, createHash("sha256").update(extension).update("\0").update(text).digest("hex").slice(0, 20));
    if (existsSync(kept)) continue;
    // Test files run in parallel processes: write aside, then rename into place.
    const aside = `${kept}.${process.pid}`;
    mkdirSync(dirname(join(aside, path as string)), { recursive: true });
    writeFileSync(join(aside, path as string), text);
    try {
      renameSync(aside, kept);
    } catch {
      rmSync(aside, { recursive: true, force: true });
    }
  }
}

/** `runWorkflow` of codemod/testing. Every test runs the workflow through this one, so the generated-output gate sees each fixture. */
export const runWorkflow: typeof runCodemodWorkflow = async (workflow, options) => {
  const run = await runCodemodWorkflow(workflow, options);
  if (run.changes) keepGenerated(run.changes as Record<string, string | null>, options?.target);
  return run;
};

/** The migration alone: no install before it and no finalize after it (tests/finalize.test.ts covers those). */
export const MIGRATION_ONLY = { install: false, finalize: false };

export const LAYOUT = `export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
`;

export const PAGE = `export default function Home() {
  return <h1>Home</h1>;
}
`;

/** package.json for a Next.js 16 app, with `extra` merged in. */
export function manifest(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ name: "app", type: "module", dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" }, ...extra }, null, 2);
}

export function fixtureApp(files: FileTree = {}, appDir = "app"): FileTree {
  return { "package.json": manifest(), [`${appDir}/layout.tsx`]: LAYOUT, [`${appDir}/page.tsx`]: PAGE, ...files };
}

/** Exercise the same sandbox host as the CLI, retaining both the output and the step trace. */
export function runFixture(target: FileTree, {
  workflow = WORKFLOW,
  params = MIGRATION_ONLY,
  given,
}: Pick<RunWorkflowOptions, "params" | "given"> & { workflow?: string } = {}) {
  return runWorkflow(workflow, { host: "quickjs", target, params, given });
}

/** The workflow's result: what it moved, skipped and flagged. */
export async function outputOf(files: FileTree): Promise<{ summary: string; dockerfiles: string[]; flagged: { file: string; line?: number; why: string }[]; dropped: { key: string; why: string }[] }> {
  const run = await runFixture(fixtureApp(files));
  if (run.status !== "succeeded") throw new Error(run.steps.find((s) => s.error)?.error ?? run.error ?? run.status);
  return run.output as never;
}

/** The files the workflow writes or changes (null for removed), on an app with a root layout and a home page unless `files` gives its own. */
export async function migrate(files: FileTree, appDir = "app"): Promise<Record<string, string | null>> {
  const run = await runFixture(fixtureApp(files, appDir));
  if (run.status !== "succeeded") throw new Error(run.steps.find((s) => s.error)?.error ?? run.error ?? run.status);
  return { ...run.changes };
}
