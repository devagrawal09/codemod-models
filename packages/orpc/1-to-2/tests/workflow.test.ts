import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { inStep } from "./helpers.ts";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));

/** An oRPC 1 app using the APIs oRPC 2 changed. */
export const SHOP = {
  "package.json": JSON.stringify({ name: "shop", dependencies: { "@orpc/server": "^1.17.3", "@orpc/client": "^1.17.3", "@orpc/react-query": "^1.17.3", zod: "^4.1.0" } }, null, 2) + "\n",
  "src/server/orpc.ts": `import { os, ORPCError } from '@orpc/server'
export const base = os.$context<{ user?: { id: string } }>()
export const authed = base.use(async ({ context, next }) => {
  if (!context.user) throw new ORPCError('UNAUTHORIZED')
  return next({ context: { user: context.user } })
})
`,
  "src/server/planets.ts": `import { ORPCError } from '@orpc/server'
import { z } from 'zod'
import { authed, base } from './orpc'
export const planetsRouter = base.prefix('/planets').tag('planets').router({
  find: base
    .input(z.object({ id: z.string() }))
    .route({ method: 'GET', path: '/{id}' })
    .handler(async ({ input }) => {
      if (input.id === 'pluto') throw new ORPCError('NOT_A_PLANET')
      return { id: input.id }
    }),
  buy: authed.route({ method: 'POST', path: '/{id}/buy' }).handler(async () => {
    throw new ORPCError('OUT_OF_STOCK', { status: 409 })
  }),
})
`,
  "src/server/root.ts": `import { lazy } from '@orpc/server'
import { planetsRouter } from './planets'
export const appRouter = { planet: planetsRouter, admin: lazy(() => import('./admin')) }
`,
  "src/server/serve.ts": `import { RPCHandler } from '@orpc/server/fetch'
import { CORSPlugin } from '@orpc/server/plugins'
import { appRouter } from './root'
export const handler = new RPCHandler(appRouter, { plugins: [new CORSPlugin()] })
`,
  "src/client/orpc.ts": `import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import { BatchLinkPlugin } from '@orpc/client/plugins'
import { createORPCReactQueryUtils } from '@orpc/react-query'
const link = new RPCLink({ url: 'http://localhost:3000/rpc', plugins: [new BatchLinkPlugin({ groups: [{ condition: () => true, context: {} }] })] })
export const client = createORPCClient(link)
export const orpc = createORPCReactQueryUtils(client, { path: ['shop'] })
`,
  "src/client/Stock.tsx": `import { useQuery } from '@tanstack/react-query'
import { orpc } from './orpc'
export const useStock = () => useQuery(orpc.planet.find.experimental_liveOptions({ input: { id: 'mars' } }))
`,
};

test("the workflow moves an oRPC 1 app's code and packages to oRPC 2", async () => {
  const run = await runWorkflow(WORKFLOW, { host: "quickjs", target: SHOP });
  assert.ok(run.ok, String(run.error));
  assert.deepEqual(Object.keys(run.changes).sort(), ["package.json", "src/client/Stock.tsx", "src/client/orpc.ts", "src/server/planets.ts", "src/server/root.ts", "src/server/serve.ts"]);
  assert.deepEqual(JSON.parse(run.changes["package.json"]!).dependencies, {
    "@orpc/server": "^2.0.0-beta.54",
    "@orpc/client": "^2.0.0-beta.54",
    "@orpc/tanstack-query": "^2.0.0-beta.54",
    zod: "^4.1.0",
    "@orpc/openapi": "^2.0.0-beta.54",
  });
  const output = run.output as { changed: string[]; leftForYou: string[] };
  assert.deepEqual(output.leftForYou.map((l) => l.replace(/:.*/, "")), ["src/server/serve.ts"]);
});

test("the migrated app reads as oRPC 2: routes, the handler's statuses and the link's origin", async () => {
  const migrated = await runWorkflow(WORKFLOW, { host: "quickjs", target: SHOP });
  const after = { ...SHOP, ...migrated.changes };
  const run = await inStep(after, `const model = orpc2({ checkVersion: false });
    const procedures = model.findProcedures(file("src/server/planets.ts")).map((p) => [p.method, p.path]);
    const link = model.findLinks(file("src/client/orpc.ts"))[0];
    return { procedures, origin: link.origin, url: link.url };`);
  assert.deepEqual(run.step("migrate").result, { procedures: [["GET", "/{id}"], ["POST", "/{id}/buy"]], origin: "http://localhost:3000", url: "/rpc" });
  assert.match(after["src/server/serve.ts"], /errorStatuses: \{ \.\.\.COMMON_ERROR_STATUSES, NOT_A_PLANET: 500, OUT_OF_STOCK: 409 \}/);
  assert.match(after["src/server/root.ts"], /os\.lazy\(\(\) => import\('\.\/admin'\)\)/);
  assert.match(after["src/client/orpc.ts"], /createRouterUtils\(client, \{ prefix: 'shop' \}\)/);
  assert.match(after["src/client/Stock.tsx"], /orpc\.planet\.find\.liveOptions\(/);
});
