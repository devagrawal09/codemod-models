import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type WorkflowRun } from "codemod/testing";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const TMP = join(PACKAGE, ".tmp");

export type Tree = Record<string, string>;

const API = {
  link: "Link",
  navigateComponent: "Navigate",
  navigateHook: "useNavigate",
  routerHook: "useRouter",
  createLink: "createLink",
  outlet: "Outlet",
  paramsHook: "useParams",
  searchHook: "useSearch",
  routeHooks: ["useSearch", "useParams", "useLoaderData", "useLoaderDeps", "useRouteContext", "useMatch"],
};
const COMPONENT = {
  name: "RouteComponent",
  page: 'function {name}() {\n  return <div>Hello "{id}"!</div>{end}\n}',
  layout: "function {name}() {\n  return <Outlet />{end}\n}",
};
/** Two adapters as an adapter model would hand them to the core, for the specs here. */
export const ADAPTERS = [
  { name: "react", packageName: "@tanstack/react-router", api: API, routeComponent: COMPONENT },
  { name: "solid", packageName: "@tanstack/solid-router", api: API, routeComponent: COMPONENT },
];

/** A React app on TanStack Router 1.x with these files. */
export function app(files: Tree, deps: Record<string, string> = { "@tanstack/react-router": "^1.130.0" }): Tree {
  return { "package.json": JSON.stringify({ name: "app", dependencies: deps }), ...files };
}

/**
 * Runs `body` inside a function step of a workflow on `target`, with
 * `tanstackRouter` and `codemod/*` in scope, through the codemod CLI.
 * `body` returns the step's result.
 */
export async function inStep(target: Tree, body: string, workflowBody = "", capabilities: ("child_process" | "fs" | "fetch")[] = [], bare = false): Promise<WorkflowRun> {
  mkdirSync(TMP, { recursive: true });
  const dir = mkdtempSync(join(TMP, "wf-"));
  writeFileSync(
    join(dir, "workflow.ts"),
    `import { step, commitChanges } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { symbols } from "codemod/semantic";
import { tanstackRouter as coreRouter } from "${bare ? "@codemod-models/tanstack-router-1" : "../../src/index.ts"}";
import { generateRouteTrees } from "../../src/tree.ts";
const ADAPTERS = ${JSON.stringify(ADAPTERS)};
const tanstackRouter = (options: object = {}) => coreRouter({ adapters: ADAPTERS, ...options });
export default async function main() {
  const result = await step("model", () => {
${body}
  });
${workflowBody}
  return result;
}
`,
  );
  // Without a codemod.yaml saying engine 2.2, the CLI runs the workflow in its 2.1 compatibility mode.
  writeFileSync(join(dir, "codemod.yaml"), `schema_version: "1.0"\nname: model-test\nversion: 0.0.0\nengine: "2.2"\nworkflow: workflow.ts\n`);
  const run = await runWorkflow(join(dir, "workflow.ts"), { host: "quickjs", target, capabilities });
  if (!run.ok) throw new Error(`workflow failed: ${run.error}`);
  return run;
}

/** Like `inStep`, but returns the error the step threw. */
export async function stepError(target: Tree, body: string): Promise<string> {
  try {
    await inStep(target, body);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("the step succeeded");
}
