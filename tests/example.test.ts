import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { changes, NUQS_1, run } from "./harness.ts";

// The example's step body, run through the harness so it resolves the model from src/.
const example = readFileSync(fileURLToPath(new URL("../examples/nuqs-2.ts", import.meta.url)), "utf8");
const body = /const \{ migrateQueryTypes, migrateParsersImport \} = nuqs\(\);\n\s*(commitChanges\(.*\);)/.exec(example)![1];

test("the nuqs 2 example moves parser imports and queryTypes in one pass", async () => {
  const r = await run(body, {
    "package.json": NUQS_1,
    "search.ts": `import { queryTypes } from "nuqs/parsers";
import { useQueryState } from "nuqs";
export const usePage = () => useQueryState("page", queryTypes.integer.withDefault(1));
`,
  }, { workflow: true });
  assert.equal(
    changes(r)["search.ts"],
    `import { useQueryState, parseAsInteger } from "nuqs";
export const usePage = () => useQueryState("page", parseAsInteger.withDefault(1));
`,
  );
});
