import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { output, run } from "./harness.ts";

// The example's step body, run through the harness so it resolves the model from src/.
const example = readFileSync(fileURLToPath(new URL("../examples/nuqs-1.ts", import.meta.url)), "utf8");
const body = /= nuqs1\(\);\n([\s\S]*?)\n  \}\)\);\n\};/.exec(example)![1];

test("the nuqs 1 example lists each state's URL keys, parsers, defaults and setter calls", async () => {
  const r = await run(body, {
    "src/search.tsx": `import { useQueryState, useQueryStates, queryTypes, parseAsString } from "nuqs";
export function Search() {
  const [page, setPage] = useQueryState("page", queryTypes.integer.withDefault(1));
  const [filters] = useQueryStates({ q: parseAsString.withDefault("") }, { urlKeys: { q: "query" } });
  setPage(2);
  setPage(null);
  return null;
}
`,
  });
  assert.deepEqual(output(r), [
    { keys: [["page", "integer", 1]], setters: 2 },
    { keys: [["query", "string", ""]], setters: 0 },
  ]);
});
