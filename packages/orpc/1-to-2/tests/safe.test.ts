import { test } from "node:test";
import assert from "node:assert/strict";
import { app, migrate } from "./helpers.ts";

const file = (pattern: string) => app({ "src/a.ts": `import { safe } from '@orpc/client'\nconst ${pattern} = await safe(client.planet.find({ id: 1 }))\n` });

test("reading safe()'s third element is reported", async () => {
  const { manual } = await migrate(file(`[error, data, isDefined]`), "reportSafeResults");
  assert.match(manual[0]!, /src\/a\.ts:2: safe\(\)'s third element is definedError in oRPC 2/);
});

test("reading isDefined from safe()'s object is reported", async () => {
  const { manual } = await migrate(file(`{ error, isDefined }`), "reportSafeResults");
  assert.equal(manual.length, 1);
});

test("reading only error and data isn't reported", async () => {
  const { manual } = await migrate(file(`[error, data]`), "reportSafeResults");
  assert.deepEqual(manual, []);
});
