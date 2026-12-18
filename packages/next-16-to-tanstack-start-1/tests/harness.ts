// Runs the package's workflow on an inline Next.js 16 app, as `codemod workflow run` does.
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree, type RunWorkflowOptions } from "codemod/testing";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));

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
