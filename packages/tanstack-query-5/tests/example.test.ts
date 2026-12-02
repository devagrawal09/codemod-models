import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, symlinkSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { app } from "./helpers.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/rename-query-key/", import.meta.url));
/** The nearest node_modules/codemod above the package: its own, or the workspace root's. */
let codemod = fileURLToPath(new URL("..", import.meta.url));
while (!existsSync(`${codemod}/node_modules/codemod`) && dirname(codemod) !== codemod) codemod = dirname(codemod);
for (const [name, target] of [["@codemod-models/tanstack-query-5", fileURLToPath(new URL("..", import.meta.url))], ["codemod", `${codemod}/node_modules/codemod`]] as const) {
  const link = `${EXAMPLE}node_modules/${name}`;
  if (lstatSync(link, { throwIfNoEntry: false })) continue;
  mkdirSync(dirname(link), { recursive: true });
  symlinkSync(target, link, "dir");
}

test("the rename-query-key example renames ['todos'] to ['tasks'] in a query and an invalidation", async () => {
  const run = await runWorkflow(`${EXAMPLE}workflow.ts`, {
    host: "quickjs",
    params: { from: '["todos"]', to: '["tasks"]' },
    target: app({
      "src/Todos.tsx": `import { useQuery, useQueryClient } from '@tanstack/react-query'
export function Todos() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['todos', 'list'], queryFn: getTodos })
  return <button onClick={() => qc.invalidateQueries({ queryKey: ['todos'] })}>{data}</button>
}
`,
    }),
  });
  assert.deepEqual(run.changes, {
    "src/Todos.tsx": `import { useQuery, useQueryClient } from '@tanstack/react-query'
export function Todos() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['tasks', 'list'], queryFn: getTodos })
  return <button onClick={() => qc.invalidateQueries({ queryKey: ['tasks'] })}>{data}</button>
}
`,
  });
});
