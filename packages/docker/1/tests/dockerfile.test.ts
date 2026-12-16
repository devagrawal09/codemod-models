import { test } from "node:test";
import assert from "node:assert/strict";

import { docker } from "../src/index.ts";

const TEXT = `ARG NODE=22
FROM node:\${NODE}-alpine AS base

# Build the app
FROM --platform=linux/amd64 base AS build
WORKDIR /repo
COPY --link package.json pnpm-lock.yaml ./
RUN corepack enable \\
  && pnpm install --frozen-lockfile
ENV NODE_ENV=production PORT="3000"
ENV LEGACY value with spaces

FROM base
WORKDIR /srv
COPY --from=build --chown=app:app /repo/dist ./dist
ENTRYPOINT ["node", "dist/server.js"]
CMD node dist/worker.js
`;

test("stages are the instructions from one FROM to the next, with their base and name", () => {
  const { read } = docker();
  const image = read(TEXT);
  assert.deepEqual(
    image.stages.map((stage) => [stage.base, stage.name, stage.instructions.length]),
    [
      [null, null, 1],
      ["node:${NODE}-alpine", "base", 3],
      ["base", "build", 7],
      ["base", null, 6],
    ],
  );
});

test("a continued instruction is one instruction over its lines", () => {
  const { read } = docker();
  const run = read(TEXT).instructions.find((i) => i.keyword === "RUN")!;
  assert.deepEqual([run.text.replace(/\s+/g, " "), run.end - run.start], ["RUN corepack enable && pnpm install --frozen-lockfile", 1]);
});

test("COPY gives its flags as written, the stage it copies from, sources and destination", () => {
  const { read, copyOf } = docker();
  const copies = read(TEXT).instructions.flatMap((i) => copyOf(i) ?? []);
  assert.deepEqual(
    copies.map(({ flags, from, sources, destination }) => ({ flags, from, sources, destination })),
    [
      { flags: ["--link"], from: null, sources: ["package.json", "pnpm-lock.yaml"], destination: "./" },
      { flags: ["--from=build", "--chown=app:app"], from: "build", sources: ["/repo/dist"], destination: "./dist" },
    ],
  );
});

test("CMD and ENTRYPOINT are read in exec and shell form, and ENV in both spellings", () => {
  const { read, commandOf, envOf } = docker();
  const image = read(TEXT);
  assert.deepEqual(
    image.instructions.flatMap((i) => commandOf(i) ?? []).map(({ keyword, form, argv }) => [keyword, form, argv]),
    [
      ["ENTRYPOINT", "exec", ["node", "dist/server.js"]],
      ["CMD", "shell", ["node", "dist/worker.js"]],
    ],
  );
  assert.deepEqual(image.instructions.flatMap(envOf), [
    { name: "NODE_ENV", value: "production" },
    { name: "PORT", value: "3000" },
    { name: "LEGACY", value: "value with spaces" },
  ]);
});

test("the working directory at an instruction is the stage's last WORKDIR before it", () => {
  const { read, workdirAt, stagesCopying } = docker();
  const image = read(TEXT);
  const [runner] = stagesCopying(image, (source) => source.endsWith("/dist"));
  assert.equal(workdirAt(runner!, runner!.instructions.find((i) => i.keyword === "COPY")!), "/srv");
  assert.equal(workdirAt(image.stages[1]!, image.stages[1]!.instructions[0]!), null);
});

test("apply rebuilds the file: replaced text, dropped instructions with the comment above them, and the new line of what stayed", () => {
  const { read, replace, remove, apply } = docker();
  const image = read(TEXT);
  const build = image.instructions.find((i) => i.text.startsWith("FROM --platform"))!;
  const entrypoint = image.instructions.find((i) => i.keyword === "ENTRYPOINT")!;
  const cmd = image.instructions.find((i) => i.keyword === "CMD")!;
  const rewritten = apply(image, [remove(build), replace(entrypoint, 'WORKDIR /srv/app\nENTRYPOINT ["node", "server.mjs"]')]);
  assert.ok(!rewritten.text.includes("# Build the app"));
  assert.ok(rewritten.text.includes('WORKDIR /srv/app\nENTRYPOINT ["node", "server.mjs"]\nCMD node dist/worker.js\n'));
  assert.equal(rewritten.lineOf(build), null);
  assert.equal(rewritten.text.split("\n")[rewritten.lineOf(cmd)! - 1], "CMD node dist/worker.js");
  assert.equal(apply(image, []).text, TEXT);
});

test("docker() takes no options", () => {
  assert.throws(() => docker({ strict: true } as never), /unknown option strict/);
});

test("rewrite gives the changes that replace the file, and none when nothing changed", () => {
  const { read, replace, rewrite } = docker();
  const image = read(TEXT);
  const cmd = image.instructions.find((i) => i.keyword === "CMD")!;
  const rewritten = rewrite("apps/web/Dockerfile", image, [replace(cmd, "CMD node dist/main.js")]);
  assert.deepEqual(rewritten.changes, [
    { op: "delete", path: "apps/web/Dockerfile" },
    { op: "create", path: "apps/web/Dockerfile", text: TEXT.replace("node dist/worker.js", "node dist/main.js") },
  ]);
  assert.deepEqual(rewrite("Dockerfile", image, []).changes, []);
});
