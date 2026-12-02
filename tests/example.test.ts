import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { app } from "./helpers.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/rename-query-key/", import.meta.url));
for (const [name, target] of [["@codemod-models/tanstack-query-4", ".."], ["codemod", "../node_modules/codemod"]] as const) {
  const link = `${EXAMPLE}node_modules/${name}`;
  if (existsSync(link)) continue;
  mkdirSync(dirname(link), { recursive: true });
  symlinkSync(fileURLToPath(new URL(target, import.meta.url)), link, "dir");
}

test("the rename-query-key example renames ['todos'] to ['tasks'] in a positional query and a key-first invalidation", async () => {
  const run = await runWorkflow(`${EXAMPLE}workflow.ts`, {
    host: "quickjs",
    params: { from: '["todos"]', to: '["tasks"]' },
    target: app({
      "src/Todos.tsx": `import { useQuery, useQueryClient } from '@tanstack/react-query'
export function Todos() {
  const qc = useQueryClient()
  const { data } = useQuery(['todos', 'list'], getTodos)
  return <button onClick={() => qc.invalidateQueries(['todos'])}>{data}</button>
}
`,
    }),
  });
  assert.deepEqual(run.changes, {
    "src/Todos.tsx": `import { useQuery, useQueryClient } from '@tanstack/react-query'
export function Todos() {
  const qc = useQueryClient()
  const { data } = useQuery(['tasks', 'list'], getTodos)
  return <button onClick={() => qc.invalidateQueries(['tasks'])}>{data}</button>
}
`,
  });
});
