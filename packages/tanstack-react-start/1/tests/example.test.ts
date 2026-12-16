import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, symlinkSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { app, startDeps } from "./helpers.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/upgrade-start/", import.meta.url));
const MODULES = `${EXAMPLE}node_modules`;
const lstatOrNull = (path: string) => lstatSync(path, { throwIfNoEntry: false }) ?? null;
/** The nearest node_modules/<name> above the package: its own, or the workspace root's. */
const installed = (name: string) => {
  let dir = fileURLToPath(new URL("..", import.meta.url));
  while (!existsSync(`${dir}/node_modules/${name}`) && dirname(dir) !== dir) dir = dirname(dir);
  return `${dir}/node_modules/${name}`;
};
const link = (name: string, to: string) => {
  if (lstatOrNull(`${MODULES}/${name}`)) return;
  mkdirSync(dirname(`${MODULES}/${name}`), { recursive: true });
  symlinkSync(to, `${MODULES}/${name}`, "dir");
};
link("@codemod-models/tanstack-react-start-1", fileURLToPath(new URL("..", import.meta.url)));
for (const name of ["tanstack-start-1", "tanstack-router-1", "tanstack-react-router-1", "react-19", "docker-1"]) link(`@codemod-models/${name}`, installed(`@codemod-models/${name}`));
link("codemod", installed("codemod"));

test("the upgrade example moves a 1.131 server route and validator to the v1 APIs", async () => {
  const run = await runWorkflow(`${EXAMPLE}workflow.ts`, {
    host: "quickjs",
    until: "Move server APIs",
    target: app(
      {
        "src/routes/api/hello.ts": `import { createServerFileRoute } from '@tanstack/react-start/server'

export const ServerRoute = createServerFileRoute('/api/hello').methods({
  GET: async () => new Response('hello'),
})
`,
        "src/greet.ts": `import { createServerFn } from '@tanstack/react-start'
export const greet = createServerFn().inputValidator((name: string) => name).handler(({ data }) => \`Hi \${data}\`)
`,
      },
      startDeps("^1.171.0"),
    ),
  });
  assert.ok(run.ok, run.error ?? undefined);
  assert.deepEqual(run.changes, {
    "src/routes/api/hello.ts": `import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/hello')({
  server: {
    handlers: {
      GET: async () => new Response('hello'),
    },
  },
})
`,
    "src/greet.ts": `import { createServerFn } from '@tanstack/react-start'
export const greet = createServerFn().validator((name: string) => name).handler(({ data }) => \`Hi \${data}\`)
`,
  });
});
