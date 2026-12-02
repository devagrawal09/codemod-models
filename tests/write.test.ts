import { test } from "node:test";
import assert from "node:assert/strict";

import { changes, failure, NUQS_1, run } from "./harness.ts";

test("queryTypes members become 2.x parsers imported from nuqs", async () => {
  const r = await run(`file.write(root.commitEdits(migrateQueryTypes(root)));`, {
    "package.json": NUQS_1,
    "a.tsx": `import { useQueryState, queryTypes } from "nuqs";
export function A() {
  const [p] = useQueryState("p", queryTypes.integer.withDefault(1));
  const [t] = useQueryState("t", queryTypes.array(queryTypes.string, "|"));
  return null;
}
`,
  });
  assert.equal(
    changes(r)["a.tsx"],
    `import { useQueryState, queryTypes, parseAsInteger, parseAsArrayOf, parseAsString } from "nuqs";
export function A() {
  const [p] = useQueryState("p", parseAsInteger.withDefault(1));
  const [t] = useQueryState("t", parseAsArrayOf(parseAsString, "|"));
  return null;
}
`,
  );
});

test("a queryTypes member with no 2.x parser throws with its place", async () => {
  const r = await run(`file.write(root.commitEdits(migrateQueryTypes(root)));`, {
    "package.json": NUQS_1,
    "a.ts": `import { queryTypes } from "nuqs";\nexport const p = queryTypes.custom;\n`,
  });
  assert.match(failure(r), /a\.ts:2: queryTypes\.custom has no 2\.x parser/);
});

test("imports from nuqs/parsers move to nuqs/server, dropping queryTypes", async () => {
  const r = await run(`file.write(root.commitEdits(migrateParsersImport(root)));`, {
    "package.json": NUQS_1,
    "a.ts": `import { queryTypes, parseAsInteger } from "nuqs/parsers";
import { queryTypes as q } from 'nuqs/parsers';
export const p = parseAsInteger;
`,
  });
  assert.equal(changes(r)["a.ts"], `import { parseAsInteger } from "nuqs/server";\nexport const p = parseAsInteger;\n`);
});
