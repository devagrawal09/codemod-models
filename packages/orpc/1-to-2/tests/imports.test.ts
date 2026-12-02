import { test } from "node:test";
import assert from "node:assert/strict";
import { app, migrate } from "./helpers.ts";

test("a moved package's import points at its oRPC 2 package", async () => {
  const { text, packages } = await migrate(app({ "src/a.ts": `import { createORPCReactQueryUtils } from '@orpc/react-query'\nexport const orpc = createORPCReactQueryUtils(client)\n` }), "migrateImports");
  assert.equal(text, `import { createRouterUtils } from '@orpc/tanstack-query'\nexport const orpc = createRouterUtils(client)\n`);
  assert.deepEqual(packages, ["@orpc/tanstack-query"]);
});

test("a renamed export is renamed in the import and at every reference", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import { ClientRetryPlugin, type ClientRetryPluginContext } from '@orpc/client/plugins'
type C = ClientRetryPluginContext
export const plugins = [new ClientRetryPlugin()]
` }), "migrateImports");
  assert.equal(text, `import { RetryLinkPlugin, type RetryLinkPluginContext } from '@orpc/client/plugins'
type C = RetryLinkPluginContext
export const plugins = [new RetryLinkPlugin()]
`);
});

test("an aliased renamed export keeps its local name", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import { CORSPlugin as Cors } from '@orpc/server/plugins'\nexport const p = new Cors()\n` }), "migrateImports");
  assert.equal(text, `import { CORSHandlerPlugin as Cors } from '@orpc/server/plugins'\nexport const p = new Cors()\n`);
});

test("an export that moved module is imported from its new module", async () => {
  const { text, packages } = await migrate(app({ "src/a.ts": `import { os, EventPublisher } from '@orpc/server'
export const pub = new EventPublisher()
export const p = os.handler(() => 1)
` }), "migrateImports");
  assert.match(text!, /^import \{ os \} from '@orpc\/server'$/m);
  assert.match(text!, /^import \{ MemoryPublisher \} from '@orpc\/publisher\/memory';?$/m);
  assert.match(text!, /new MemoryPublisher\(\)/);
  assert.deepEqual(packages, ["@orpc/publisher"]);
});

test("an import of only moved exports is replaced by the new module's import", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import { BodyLimitPlugin } from '@orpc/server'\nexport const p = new BodyLimitPlugin({ maxBodySize: 1 })\n` }), "migrateImports");
  assert.equal(text, `import { RequestLimitHandlerPlugin } from '@orpc/server/plugins'\nexport const p = new RequestLimitHandlerPlugin({ maxBodySize: 1 })\n`);
});

test("a namespace member that was renamed is renamed", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import * as plugins from '@orpc/client/plugins'\nexport const p = new plugins.DedupeRequestsPlugin({})\n` }), "migrateImports");
  assert.match(text!, /new plugins\.DedupeLinkPlugin\(/);
});

test("the Zod 4 converter moves from @orpc/zod/zod4 to @orpc/zod", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import { ZodToJsonSchemaConverter } from '@orpc/zod/zod4'\nexport const c = new ZodToJsonSchemaConverter()\n` }), "migrateImports");
  assert.equal(text, `import { ZodToJsonSchemaConverter } from '@orpc/zod'\nexport const c = new ZodToJsonSchemaConverter()\n`);
});

test("@orpc/zod's Zod 3 converter is reported, not rewritten", async () => {
  const { text, manual } = await migrate(app({ "src/a.ts": `import { ZodToJsonSchemaConverter } from '@orpc/zod'\nexport const c = new ZodToJsonSchemaConverter()\n` }), "migrateImports");
  assert.equal(text, null);
  assert.match(manual.join("\n"), /src\/a\.ts:1: @orpc\/zod reads Zod 4/);
});

test("@orpc/react is reported with where it went", async () => {
  const { text, manual } = await migrate(app({ "src/a.ts": `import { createActionableClient } from '@orpc/react'\n` }), "migrateImports");
  assert.equal(text, null);
  assert.match(manual[0]!, /@orpc\/next/);
});

test("an export oRPC 2 dropped is reported and left", async () => {
  const { text, manual } = await migrate(app({ "src/a.ts": `import { StrictGetMethodPlugin } from '@orpc/server/plugins'\nexport const p = new StrictGetMethodPlugin()\n` }), "migrateImports");
  assert.equal(text, null);
  assert.match(manual[0]!, /StrictGetMethodPlugin is gone in oRPC 2/);
});
