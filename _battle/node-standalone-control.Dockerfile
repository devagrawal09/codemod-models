FROM node:22-alpine AS base
WORKDIR /app
FROM base AS build
COPY . .
RUN corepack enable && pnpm install --frozen-lockfile
RUN pnpm --filter @node-core/website build
FROM base AS runner
COPY --from=build /app/apps/site/.next/standalone ./
COPY --from=build /app/apps/site/.next/static ./apps/site/.next/static
CMD ["node", "apps/site/server.js"]
