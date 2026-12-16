import { test } from "node:test";
import assert from "node:assert/strict";

import { docker } from "@codemod-models/docker-1";
import { leftInImage, nextImage } from "@codemod-models/next-16/docker";
import { nitroServer } from "@codemod-models/tanstack-start-1/docker";
import { outputOf } from "./harness.ts";

/** The workflow's Dockerfile step on one file: the new text when it changed, and what is left for a person. */
function migrateDockerfileAt(path: string, text: string, appDir: string) {
  const { read, apply } = docker();
  const image = nextImage(path, read(text), appDir);
  if (!image) return null;
  const rewritten = apply(image.dockerfile, nitroServer(image.servers, { workdirNote: "Next.js's server ran from the app's directory; process.cwd() reads expect it." }));
  return { ...(rewritten.text !== text ? { text: rewritten.text } : {}), flagged: leftInImage(image, rewritten) };
}

// Next.js's with-docker example: deps, builder and runner stages.
const BUILD_STAGES = `FROM node:22-alpine AS base

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable pnpm && pnpm i --frozen-lockfile

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable pnpm && pnpm run build
`;

const RUNNER = `FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs
COPY --from=builder /app/public ./public
RUN mkdir .next
RUN chown nextjs:nodejs .next
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
`;

test("only the stage that copies the standalone build is rewritten, with its COPY flags kept", () => {
  const out = migrateDockerfileAt("Dockerfile", `${BUILD_STAGES}\n${RUNNER}`, ".");
  assert.equal(
    out?.text,
    `${BUILD_STAGES}
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.output ./.output
USER nextjs
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
`,
  );
  assert.deepEqual(out?.flagged, []);
});

test("a monorepo app's standalone copy keeps every flag and runs from the app's directory", () => {
  const text = `FROM node:22-alpine AS runner
WORKDIR /repo
COPY --link --from=build --chown=1001:1001 --chmod=755 /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
CMD ["node", "apps/web/server.js"]
`;
  assert.equal(
    migrateDockerfileAt("apps/web/Dockerfile", text, "apps/web")?.text,
    `FROM node:22-alpine AS runner
WORKDIR /repo
COPY --link --from=build --chown=1001:1001 --chmod=755 /repo/apps/web/.output ./apps/web/.output
# Next.js's server ran from the app's directory; process.cwd() reads expect it.
WORKDIR /repo/apps/web
CMD ["node", ".output/server/index.mjs"]
`,
  );
});

test("a later stage that still runs server.js is flagged and left as it is", () => {
  const text = `${BUILD_STAGES}\n${RUNNER}\nFROM runner AS debug\nCMD ["node", "--inspect", "server.js"]\n`;
  const out = migrateDockerfileAt("Dockerfile", text, ".");
  assert.ok(out?.text?.endsWith(`FROM runner AS debug\nCMD ["node", "--inspect", "server.js"]\n`));
  const lines = out!.text!.split("\n");
  assert.deepEqual(
    out?.flagged.map((f) => lines[f.line! - 1]),
    [`CMD ["node", "--inspect", "server.js"]`],
  );
});

test("a stage of another recipe that copies .next is flagged, not rewritten", () => {
  const assets = `FROM nginx:alpine AS assets\nCOPY --from=builder /app/.next/static /usr/share/nginx/html/_next/static\n`;
  const out = migrateDockerfileAt("Dockerfile", `${BUILD_STAGES}\n${RUNNER}\n${assets}`, ".");
  assert.ok(out?.text?.endsWith(assets));
  assert.deepEqual(
    out?.flagged.map((f) => f.why),
    ["still refers to Next.js's build output or CLI (line of the rewritten file)"],
  );
});

test("a recipe without the standalone build is flagged on each line naming .next or the CLI, exec form included", async () => {
  const text = `FROM node:22-alpine AS builder\nWORKDIR /app\nCOPY . .\nRUN npm ci && npx next build\n\nFROM node:22-alpine\nWORKDIR /app\nCOPY --from=builder /app/.next ./.next\nCMD ["npx", "next", "start"]\n`;
  const { flagged } = await outputOf({ Dockerfile: text });
  assert.deepEqual(
    flagged.filter((f) => f.file === "Dockerfile").map((f) => f.line),
    [4, 8, 9],
  );
});

test("a stage that copies the standalone build twice is left as it is and flagged", () => {
  const text = `FROM node:22-alpine
WORKDIR /app
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/standalone ./copy
CMD ["node", "server.js"]
`;
  const out = migrateDockerfileAt("Dockerfile", text, ".");
  assert.equal(out?.text, undefined);
  assert.deepEqual(
    out?.flagged.map((f) => f.line),
    [3, 4, 5],
  );
});
