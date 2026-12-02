import { test } from "node:test";
import assert from "node:assert/strict";
import { app, migrate } from "./helpers.ts";

const client = (options: string, imports = `import { RPCLink } from '@orpc/client/fetch'\n`) =>
  app({ "src/a.ts": `${imports}export const link = new RPCLink(${options})\n` });

test("an absolute url splits into origin and url", async () => {
  const { text } = await migrate(client(`{ url: 'https://api.example.com/rpc' }`), "migrateLinks");
  assert.match(text!, /new RPCLink\(\{ origin: 'https:\/\/api\.example\.com', url: '\/rpc' \}\)/);
});

test("a template url with a leading expression splits into that origin", async () => {
  const { text } = await migrate(client("{ url: `${window.location.origin}/rpc` }"), "migrateLinks");
  assert.match(text!, /\{ origin: window\.location\.origin, url: '\/rpc' \}/);
});

test("a concatenated url splits into its left side", async () => {
  const { text } = await migrate(client(`{ url: BASE + '/rpc' }`), "migrateLinks");
  assert.match(text!, /\{ origin: BASE, url: '\/rpc' \}/);
});

test("a relative url is left as it is", async () => {
  const { text, manual } = await migrate(client(`{ url: '/rpc' }`), "migrateLinks");
  assert.equal(text, null);
  assert.deepEqual(manual, []);
});

test("a url it can't split is reported", async () => {
  const { text, manual } = await migrate(client(`{ url: env.RPC_URL }`), "migrateLinks");
  assert.equal(text, null);
  assert.match(manual[0]!, /split this url by hand/);
});

test("clientInterceptors becomes transportInterceptors", async () => {
  const { text } = await migrate(client(`{ url: '/rpc', clientInterceptors: [log] }`), "migrateLinks");
  assert.match(text!, /\{ url: '\/rpc', transportInterceptors: \[log\] \}/);
});

test("an OpenAPI link is migrated like an RPC link", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import { OpenAPILink } from '@orpc/openapi-client/fetch'\nexport const link = new OpenAPILink(contract, { url: 'https://api.example.com/api' })\n` }), "migrateLinks");
  assert.match(text!, /\{ origin: 'https:\/\/api\.example\.com', url: '\/api' \}/);
});

test("a custom fetch is reported", async () => {
  const { manual } = await migrate(client(`{ url: '/rpc', fetch: (request, init) => fetch(request, init) }`), "migrateLinks");
  assert.match(manual[0]!, /fetch gets \(url, init, options, path\)/);
});

const plugin = (code: string) => app({ "src/a.ts": `import { BatchLinkPlugin, ClientRetryPlugin, DedupeRequestsPlugin } from '@orpc/client/plugins'\nimport { CORSPlugin } from '@orpc/server/plugins'\nexport const p = ${code}\n` });

test("a batch plugin keeps oRPC 1's streaming mode", async () => {
  const { text } = await migrate(plugin(`new BatchLinkPlugin({ groups: [] })`), "migratePlugins");
  assert.match(text!, /new BatchLinkPlugin\(\{ groups: \[\], mode: 'streaming' \}\)/);
});

test("exclude becomes a negated filter", async () => {
  const { text } = await migrate(plugin(`new DedupeRequestsPlugin({ groups: [], exclude: ({ path }) => path[0] === 'live' })`), "migratePlugins");
  assert.match(text!, /filter: \(\{ path \}\) => !\(path\[0\] === 'live'\)/);
});

test("a retry plugin keeps retrying every error by default", async () => {
  const { text } = await migrate(plugin(`new ClientRetryPlugin()`), "migratePlugins");
  assert.match(text!, /new ClientRetryPlugin\(\{ default: \{ shouldRetry: true \} \}\)/);
});

test("a retry plugin's default context gets shouldRetry: true", async () => {
  const { text } = await migrate(plugin(`new ClientRetryPlugin({ default: { retry: 3 } })`), "migratePlugins");
  assert.match(text!, /default: \{ retry: 3, shouldRetry: true \}/);
});

test("a CORS plugin keeps echoing the origin and is reported", async () => {
  const { text, manual } = await migrate(plugin(`new CORSPlugin()`), "migratePlugins");
  assert.match(text!, /new CORSPlugin\(\{ origin: \(origin\) => origin \}\)/);
  assert.match(manual[0]!, /list the origins you allow/);
});

test("a CORS plugin with its own origin is left", async () => {
  const { text, manual } = await migrate(plugin(`new CORSPlugin({ origin: 'https://example.com' })`), "migratePlugins");
  assert.equal(text, null);
  assert.deepEqual(manual, []);
});

test("rootInterceptors becomes routingInterceptors", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import { RPCHandler } from '@orpc/server/fetch'\nexport const h = new RPCHandler(router, { rootInterceptors: [log] })\n` }), "migrateHandlers");
  assert.match(text!, /\{ routingInterceptors: \[log\] \}/);
});

test("a keep-alive option of the handler is reported", async () => {
  const { manual } = await migrate(app({ "src/a.ts": `import { RPCHandler } from '@orpc/server/fetch'\nexport const h = new RPCHandler(router, { eventIteratorKeepAliveInterval: 5000 })\n` }), "migrateHandlers");
  assert.match(manual[0]!, /keepAlive: boolean \| \{ interval, comment \}/);
});
