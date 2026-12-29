import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow, type WorkflowRun } from "codemod/testing";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const TMP = join(PACKAGE, ".tmp");

export type Tree = Record<string, string>;

const routerAdapter = (name: string) => ({
  name,
  packageName: `@tanstack/${name}-router`,
  api: {
    link: "Link",
    navigateComponent: "Navigate",
    navigateHook: "useNavigate",
    routerHook: "useRouter",
    createLink: "createLink",
    outlet: "Outlet",
    paramsHook: "useParams",
    searchHook: "useSearch",
    routeHooks: ["useSearch", "useParams", "useLoaderData", "useLoaderDeps", "useRouteContext", "useMatch"],
  },
  routeComponent: null,
});
/** Two adapters as an adapter model would hand them to the core, for the specs here. */
export const ADAPTERS = [
  { name: "react", packageName: "@tanstack/react-start", earlierPackageNames: ["@tanstack/start"], router: routerAdapter("react") },
  { name: "solid", packageName: "@tanstack/solid-start", earlierPackageNames: [], router: routerAdapter("solid") },
];

/** Dependencies of a React Start app at `version`. */
export function startDeps(version = "^1.170.20"): Record<string, string> {
  return { "@tanstack/react-start": version, "@tanstack/react-router": "^1.170.0" };
}

/** A React Start app with these files. */
export function app(files: Tree, deps: Record<string, string> = startDeps()): Tree {
  return { "package.json": JSON.stringify({ name: "app", dependencies: deps }), ...files };
}

/** The same files as a package at `dir` of a workspace. */
export function pkg(dir: string, files: Tree, deps: Record<string, string> = startDeps()): Tree {
  return Object.fromEntries(Object.entries(app(files, deps)).map(([path, text]) => [`${dir}/${path}`, text]));
}

/** Parses a file of the target inside a step. */
export const PARSE = `const parseFile = (path) => parse({ text: files.read(path), path }).root();`;

/**
 * Runs `body` inside a function step of a workflow on `target`, with
 * `tanstackStart` and `codemod/*` in scope, through the codemod CLI.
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
import { tanstackStart as coreStart } from "${bare ? "@codemod-models/tanstack-start-1" : "../../src/index.ts"}";
import { generateRouteTrees } from "../../src/tree.ts";
const ADAPTERS = ${JSON.stringify(ADAPTERS)};
const tanstackStart = (options: object = {}) => coreStart({ adapters: ADAPTERS, ...options });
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
