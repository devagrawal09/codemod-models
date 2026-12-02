import { test } from "node:test";
import assert from "node:assert/strict";
import { app, migrate } from "./helpers.ts";

const file = (body: string) => app({ "src/a.ts": `import { createTanstackQueryUtils } from '@orpc/tanstack-query'\n${body}` });

test("a one-segment path becomes a prefix", async () => {
  const { text } = await migrate(file(`export const orpc = createTanstackQueryUtils(client, { path: ['shop'] })\n`), "migrateQueryUtils");
  assert.match(text!, /createTanstackQueryUtils\(client, \{ prefix: 'shop' \}\)/);
});

test("a path of several segments is reported", async () => {
  const { text, manual } = await migrate(file(`export const orpc = createTanstackQueryUtils(client, { path: ['shop', 'v1'] })\n`), "migrateQueryUtils");
  assert.equal(text, null);
  assert.match(manual[0]!, /set prefix by hand/);
});

test("experimental_defaults is reported", async () => {
  const { manual } = await migrate(file(`export const orpc = createTanstackQueryUtils(client, { experimental_defaults: {} })\n`), "migrateQueryUtils");
  assert.match(manual[0]!, /experimental_defaults is gone/);
});

test("experimental stream options lose their prefix and queryFnOptions becomes fnOptions", async () => {
  const { text } = await migrate(file(`export const orpc = createTanstackQueryUtils(client)
export const q = orpc.planet.live.experimental_streamedOptions({ input: {}, queryFnOptions: { refetchMode: 'append' } })
export const k = orpc.planet.live.experimental_liveKey()
`), "migrateQueryUtils");
  assert.match(text!, /orpc\.planet\.live\.streamedOptions\(\{ input: \{\}, fnOptions: \{ refetchMode: 'append' \} \}\)/);
  assert.match(text!, /orpc\.planet\.live\.liveKey\(\)/);
});
