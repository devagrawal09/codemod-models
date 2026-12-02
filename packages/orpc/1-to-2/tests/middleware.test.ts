import { test } from "node:test";
import assert from "node:assert/strict";
import { app, migrate } from "./helpers.ts";

const file = (body: string) => app({ "src/a.ts": `import { os } from '@orpc/server'\n${body}` });

test("a middleware's output(value) becomes done({ output: value })", async () => {
  const { text } = await migrate(file(`export const cache = os.middleware(async ({ next }, input, output) => {
  const hit = get(input)
  if (hit) return output(hit)
  return next()
})
`), "migrateMiddlewareOutput");
  assert.match(text!, /async \(\{ next \}, input, done\) =>/);
  assert.match(text!, /return done\(\{ output: hit \}\)/);
});

test("an inline middleware given to use() is migrated too", async () => {
  const { text } = await migrate(file(`export const p = os.use(({ next }, input, output) => output(1)).handler(() => 1)\n`), "migrateMiddlewareOutput");
  assert.match(text!, /\(\{ next \}, input, done\) => done\(\{ output: 1 \}\)/);
});

test("a middleware that passes output on is reported", async () => {
  const { text, manual } = await migrate(file(`export const m = os.middleware(({ next }, input, output) => helper(output))\n`), "migrateMiddlewareOutput");
  assert.match(text!, /done/);
  assert.match(manual.join("\n"), /done/);
});

test("a middleware that names its third parameter otherwise keeps it", async () => {
  const { text } = await migrate(file(`export const m = os.middleware(({ next }, input, respond) => respond(1))\n`), "migrateMiddlewareOutput");
  assert.match(text!, /\(\{ next \}, input, respond\) => respond\(\{ output: 1 \}\)/);
});
