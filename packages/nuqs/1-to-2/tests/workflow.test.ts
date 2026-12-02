import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { runWorkflow } from "codemod/testing";

import { NUQS_1 } from "./harness.ts";

const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));

test("the workflow moves parser imports and queryTypes in every ts, tsx, js and jsx file", async () => {
  const r = await runWorkflow(workflow, {
    host: "quickjs",
    target: {
      "package.json": NUQS_1,
      "search.ts": `import { queryTypes } from "nuqs/parsers";
import { useQueryState } from "nuqs";
export const usePage = () => useQueryState("page", queryTypes.integer.withDefault(1));
`,
      "legacy.jsx": `import { parseAsString } from "nuqs/parsers";
export const q = parseAsString;
`,
    },
  });
  assert.deepEqual(r.changes, {
    "search.ts": `import { useQueryState, parseAsInteger } from "nuqs";
export const usePage = () => useQueryState("page", parseAsInteger.withDefault(1));
`,
    "legacy.jsx": `import { parseAsString } from "nuqs/server";
export const q = parseAsString;
`,
  });
});
