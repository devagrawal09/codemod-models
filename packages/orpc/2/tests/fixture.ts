import { app, type Tree } from "./helpers.ts";

/** An app shaped like a real oRPC 2 codebase: base builders, procedure factories, routers in files, an identity wrapper, a lazy router and typed clients. */
export const SHOP: Tree = app({
  "src/server/orpc.ts": `import { os, ORPCError } from '@orpc/server'
export const base = os.$context<{ user?: { id: string } }>()
const timing = base.middleware(async ({ next }) => next())
export const publicProcedure = base.use(timing)
export function createProtectedProcedure(limit: number) {
  return publicProcedure.use(async ({ context, next }) => {
    if (!context.user) throw new ORPCError('UNAUTHORIZED', { message: 'Sign in' })
    return next({ context: { user: context.user } })
  })
}
export const protectedProcedure = createProtectedProcedure(10)
export function createRouter<T>(router: T): T {
  return router
}
`,
  "src/server/planets.ts": `import { z } from 'zod'
import { openapi } from '@orpc/openapi'
import { protectedProcedure, publicProcedure } from './orpc'
export const find = publicProcedure
  .input(z.object({ id: z.string() }))
  .meta(openapi({ method: 'GET', path: '/planets/{id}' }))
  .handler(async ({ input }) => ({ id: input.id }))
export const planetsRouter = {
  find,
  create: protectedProcedure
    .errors({ CONFLICT: { message: 'Exists' } })
    .input(z.object({ name: z.string() }))
    .handler(async ({ input, errors }) => {
      if (input.name === 'Earth') throw errors.CONFLICT()
      return { id: '1' }
    }),
}
`,
  "src/server/admin.ts": `import { publicProcedure } from './orpc'
export default {
  stats: publicProcedure.handler(async () => 42),
}
`,
  "src/server/root.ts": `import { os } from '@orpc/server'
import { createRouter } from './orpc'
import { planetsRouter } from './planets'
export const appRouter = createRouter({
  planet: planetsRouter,
  admin: os.lazy(() => import('./admin')),
})
export type AppRouter = typeof appRouter
`,
  "src/client/orpc.ts": `import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import { RetryLinkPlugin } from '@orpc/client/plugins'
import type { RouterClient } from '@orpc/server'
import { createRouterUtils } from '@orpc/tanstack-query'
import type { AppRouter } from '../server/root'
const link = new RPCLink({ origin: 'http://localhost:3000', url: '/rpc', plugins: [new RetryLinkPlugin()] })
export const client: RouterClient<AppRouter> = createORPCClient(link)
export const orpc = createRouterUtils(client)
`,
  "src/client/Planet.tsx": `import { useQuery, useMutation } from '@tanstack/react-query'
import { client, orpc } from './orpc'
export function Planet({ id }) {
  const { data } = useQuery(orpc.planet.find.queryOptions({ input: { id } }))
  const create = useMutation(orpc.planet.create.mutationOptions())
  const reload = () => client.planet.find({ id })
  return data
}
`,
  "src/server/caller.ts": `import { createRouterClient } from '@orpc/server'
import { appRouter } from './root'
export const caller = createRouterClient(appRouter, { context: {} })
export const stats = () => caller.admin.stats()
`,
});
