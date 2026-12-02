import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./helpers.ts";
import { SHOP } from "./fixture.ts";

test("a procedure built on base builders and procedure factories in other files carries their middleware and its own steps", async () => {
  const run = await inStep(
    SHOP,
    `const { findProcedures } = orpc();
     return findProcedures(parseFile("src/server/planets.ts")).map((p) => [p.baseNode.text(), p.middlewareNodes.length, p.localMethods, !!p.inputNode, !!p.handlerNode]);`,
  );
  assert.deepEqual(run.output, [
    ["publicProcedure", 1, ["input", "route", "handler"], true, true],
    ["protectedProcedure", 2, ["errors", "input", "handler"], true, true],
  ]);
});

test("a procedure's route method and path come from its .route() object", async () => {
  const run = await inStep(SHOP, `return orpc().findProcedures(parseFile("src/server/planets.ts")).map((p) => [p.method, p.path]);`);
  assert.deepEqual(run.output, [["GET", "/planets/{id}"], [null, null]]);
});

test("only names bound to an oRPC import build procedures, through aliases and namespace imports", async () => {
  const run = await inStep(
    app({
      "src/a.ts": `import { os as server } from '@orpc/server'
import * as orpc from '@orpc/server'
const os = { handler: (fn) => fn }
export const aliased = server.handler(() => 1)
export const namespaced = orpc.os.handler(() => 2)
export const local = os.handler(() => 3)
`,
    }),
    `return orpc().findProcedures(parseFile("src/a.ts")).map((p) => p.node.text());`,
  );
  assert.deepEqual(run.output, ["server.handler(() => 1)", "orpc.os.handler(() => 2)"]);
});

test("a router reaches each procedure by key path, through identity wrappers, imported sub-routers, shorthands and lazy imports", async () => {
  const run = await inStep(
    SHOP,
    `const { findRouters, proceduresOf } = orpc();
     return proceduresOf(findRouters(parseFile("src/server/root.ts"))[0]).map((p) => [p.path.join("."), p.procedure.node.getRoot().relativeFilename()]);`,
  );
  assert.deepEqual(run.output, [
    ["planet.find", "src/server/planets.ts"],
    ["planet.create", "src/server/planets.ts"],
    ["admin.stats", "src/server/admin.ts"],
  ]);
});

test("the routers clients and handlers serve are the root routers", async () => {
  const run = await inStep(SHOP, `return orpc().findRootRouters().map((r) => [r.node.getRoot().relativeFilename(), r.nameNode?.text()]);`);
  assert.deepEqual(run.output, [["src/server/root.ts", "appRouter"]]);
});

test("client calls give the path, the method (a direct call or a query utils method) and the input", async () => {
  const run = await inStep(
    SHOP,
    `return orpc().findClientCalls(parseFile("src/client/Planet.tsx")).map((c) => [c.client.api, c.path.join("."), c.method, c.inputNode?.text() ?? null]);`,
  );
  assert.deepEqual(run.output, [
    ["createTanstackQueryUtils", "planet.find", "queryOptions", "{ id }"],
    ["createTanstackQueryUtils", "planet.create", "mutationOptions", null],
    ["createORPCClient", "planet.find", "call", "{ id }"],
  ]);
});

test("a client call reaches its procedure through the client's RouterClient<AppRouter> type and the utils wrapping it", async () => {
  const run = await inStep(
    SHOP,
    `const { findClientCalls, procedureOfCall } = orpc();
     return findClientCalls(parseFile("src/client/Planet.tsx")).map((c) => procedureOfCall(c)?.localMethods.join(","));`,
  );
  assert.deepEqual(run.output, ["input,route,handler", "errors,input,handler", "input,route,handler"]);
});

test("a server-side client's call reaches a procedure in a lazy router", async () => {
  const run = await inStep(
    SHOP,
    `const { findClientCalls, procedureOfCall } = orpc();
     return findClientCalls(parseFile("src/server/caller.ts")).map((c) => procedureOfCall(c)?.node.text());`,
  );
  assert.deepEqual(run.output, ["publicProcedure.handler(async () => 42)"]);
});

test("a procedure's callers are the client calls that reach it in any file, also as a lookup", async () => {
  const run = await inStep(
    SHOP,
    `const { findProcedures, callersOf, callsLookup } = orpc();
     const [find, create] = findProcedures(parseFile("src/server/planets.ts"));
     const where = (n) => n.getRoot().relativeFilename() + ":" + (n.range().start.line + 1);
     return [callersOf(find).map((c) => where(c.node) + " " + c.method), callsLookup().get(create.node).map((e) => where(e.node) + " " + e.method)];`,
  );
  assert.deepEqual(run.output, [
    ["src/client/Planet.tsx:4 queryOptions", "src/client/Planet.tsx:6 call"],
    ["src/client/Planet.tsx:5 mutationOptions"],
  ]);
});

test("contract-first: an implementer's procedures know their contract path, and a ContractRouterClient's calls reach the contract", async () => {
  const run = await inStep(
    app({ "src/contract.ts": `import { oc } from '@orpc/contract'
import { z } from 'zod'
export const contract = { planet: { find: oc.route({ method: 'GET', path: '/planets/{id}' }).input(z.object({ id: z.string() })) } }
`,
      "src/server.ts": `import { implement } from '@orpc/server'
import { contract } from './contract'
const os = implement(contract)
export const router = os.router({ planet: { find: os.planet.find.handler(({ input }) => input) } })
`,
      "src/client.ts": `import type { ContractRouterClient } from '@orpc/contract'
import { createORPCClient } from '@orpc/client'
import { contract } from './contract'
declare const link: any
const client: ContractRouterClient<typeof contract> = createORPCClient(link)
export const planet = client.planet.find({ id: '1' })
`,
    }, { "@orpc/server": "^1.15.7", "@orpc/contract": "^1.15.7", "@orpc/client": "^1.15.7" }),
    `const { findProcedures, findClientCalls, procedureOfCall } = orpc();
     const impl = findProcedures(parseFile("src/server.ts"))[0];
     const call = findClientCalls(parseFile("src/client.ts"))[0];
     const target = procedureOfCall(call);
     return [impl.builder, impl.contractPath, target.builder, target.path];`,
  );
  assert.deepEqual(run.output, ["implement", "planet.find", "contract", "/planets/{id}"]);
});

test("links and handlers give their url, adapter, router and plugins", async () => {
  const run = await inStep(
    app({
      "src/server.ts": `import { RPCHandler } from '@orpc/server/fetch'
import { CORSPlugin } from '@orpc/server/plugins'
import { onError } from '@orpc/server'
import { router } from './router'
export const handler = new RPCHandler(router, { plugins: [new CORSPlugin()], interceptors: [onError((e) => console.error(e))] })
`,
      "src/client.ts": `import { RPCLink } from '@orpc/client/fetch'
import { BatchLinkPlugin } from '@orpc/client/plugins'
export const link = new RPCLink({ url: 'http://localhost/rpc', plugins: [new BatchLinkPlugin({ groups: [] })] })
`,
    }),
    `const { findHandlers, findLinks, findPlugins } = orpc();
     const h = findHandlers(parseFile("src/server.ts"))[0];
     const l = findLinks(parseFile("src/client.ts"))[0];
     const sides = ["src/server.ts", "src/client.ts"].flatMap((f) => findPlugins(parseFile(f)).map((p) => p.api + ":" + p.side));
     return [h.api, h.adapter, h.routerNode.text(), h.pluginNodes.length, h.interceptorNodes.length, l.url, sides];`,
  );
  assert.deepEqual(run.output, ["RPCHandler", "fetch", "router", 1, 1, "http://localhost/rpc", ["CORSPlugin:handler", "BatchLinkPlugin:link"]]);
});

test("errors thrown with new ORPCError and errors.CODE(), and the codes .errors() defines, give their code, status and message", async () => {
  const run = await inStep(
    SHOP,
    `const { findErrors, findErrorDefinitions } = orpc();
     const thrown = ["src/server/orpc.ts", "src/server/planets.ts"].flatMap((f) => findErrors(parseFile(f)).map((e) => [e.kind, e.code, e.message]));
     const defined = findErrorDefinitions(parseFile("src/server/planets.ts")).map((d) => [d.code, d.status, d.message]);
     return { thrown, defined };`,
  );
  assert.deepEqual(run.output, {
    thrown: [["orpc-error", "UNAUTHORIZED", "Sign in"], ["defined", "CONFLICT", null]],
    defined: [["CONFLICT", 409, "Exists"]],
  });
});

test("a client typed by a type argument reaches its router like an annotated one", async () => {
  const run = await inStep(
    app({
      "src/router.ts": `import { os } from '@orpc/server'\nexport const router = { ping: os.handler(() => 'pong') }\n`,
      "src/client.ts": `import { createORPCClient } from '@orpc/client'
import type { RouterClient } from '@orpc/server'
import type { router } from './router'
declare const link: any
const client = createORPCClient<RouterClient<typeof router>>(link)
export const pong = client.ping()
`,
    }),
    `const { findClientCalls, procedureOfCall } = orpc();
     return procedureOfCall(findClientCalls(parseFile("src/client.ts"))[0])?.node.text();`,
  );
  assert.equal(run.output, "os.handler(() => 'pong')");
});
