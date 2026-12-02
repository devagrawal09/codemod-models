import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, symlinkSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { app, startDeps } from "./helpers.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/upgrade-start/", import.meta.url));
const MODULES = `${EXAMPLE}node_modules`;
const link = (name: string, to: string) => {
  if (existsSync(`${MODULES}/${name}`)) return;
  mkdirSync(dirname(`${MODULES}/${name}`), { recursive: true });
  symlinkSync(fileURLToPath(new URL(to, import.meta.url)), `${MODULES}/${name}`, "dir");
};
link("@jssg-models/tanstack-start-1", "..");
link("@jssg-models/tanstack-router-1", "../node_modules/@jssg-models/tanstack-router-1");
link("codemod", "../node_modules/codemod");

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
