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

test("read keeps heredocs and continued comments out of the stage and COPY lists", () => {
  const { read, copyOf, rewrite } = docker();
  const text = [
    "# syntax=docker/dockerfile:1",
    "arg BASE=node:22",
    "from ${BASE} as build",
    `run <<'SCRIPT' <<-CONFIG`,
    "FROM ignored",
    "COPY ignored/standalone /",
    "SCRIPT",
    "\tCONFIG",
    "from ${BASE}",
    "copy --from=build \\",
    "  # instructions continue below",
    "",
    "  --chown=node:node /app/.next/standalone ./",
    "copy <<EOF /message",
    "content",
    "EOF",
    "",
  ].join("\r\n");
  const image = read(text);
  assert.deepEqual(image.stages.map(s => [s.base, s.name]), [[null, null], ["${BASE}", "build"], ["${BASE}", null]]);
  const copies = image.instructions.flatMap(i => copyOf(i) ?? []);
  assert.equal(copies.length, 1);
  assert.deepEqual(copies[0]!.flags, ["--from=build", "--chown=node:node"]);
  assert.deepEqual(copies[0]!.sources, ["/app/.next/standalone"]);
  assert.deepEqual([copies[0]!.instruction.start, copies[0]!.instruction.end], [9, 12]);
  assert.deepEqual(rewrite("Dockerfile", image, []).changes, []);
});

test("rewrites keep untouched whitespace, CRLF, parser directives and line mappings", () => {
  const { read, replace, remove, rewrite } = docker();
  const text = "# escape=`\r\nARG UNUSED=true\r\n\r\n\r\nFROM node:22\r\nRUN echo he`\r\nllo\r\nCMD node old.js\r\n";
  const image = read(text);
  const arg = image.instructions.find(i => i.keyword === "ARG")!;
  const run = image.instructions.find(i => i.keyword === "RUN")!;
  const cmd = image.instructions.find(i => i.keyword === "CMD")!;
  assert.equal(run.args, "echo hello");
  assert.equal(rewrite("Dockerfile", image, []).text, text);
  const result = rewrite("Dockerfile", image, [remove(arg), replace(cmd, "WORKDIR /app\nCMD node new.js")]);
  assert.equal(result.text, text.replace("ARG UNUSED=true\r\n", "").replace("CMD node old.js", "WORKDIR /app\r\nCMD node new.js"));
  assert.equal(result.lineOf(run), 5);
});

test("an unterminated heredoc is an error, not a stage or recipe guess", () => {
  assert.throws(() => docker().read("FROM node:22\nRUN <<EOF\nCOPY /app/.next/standalone /\n"), /line 2: unterminated heredoc EOF/);
});

test("JSON COPY preserves paths containing spaces and flags", () => {
  const d = docker();
  const image = d.read(`FROM node:22\ncopy --from=build --chown=node:node ["/app with spaces/.next/standalone", "/srv with spaces/"]\n`);
  const copy = d.copyOf(image.instructions[1]!)!;
  assert.deepEqual(copy.flags, ["--from=build", "--chown=node:node"]);
  assert.deepEqual(copy.sources, ["/app with spaces/.next/standalone"]);
  assert.equal(copy.destination, "/srv with spaces/");
  assert.equal(d.copyOf(d.read(`COPY --from=builder ["src","dest",]`).instructions[0]!), null);
});

test("an earlier stage's WORKDIR survives inheritance and relative WORKDIR instructions", () => {
  const d = docker();
  const [, stage] = d.read("FROM node AS base\nWORKDIR /srv/apps\nFROM base\nWORKDIR web\nWORKDIR ../store\nCMD node server.js").stages;
  assert.equal(d.workdirAt(stage!, stage!.instructions.at(-1)!), "/srv/apps/store");
});

test("a variable in WORKDIR makes it unknown until a literal absolute directory resets it", () => {
  const d = docker();
  const [parent, stage] = d.read(`FROM node AS base
WORKDIR /srv
WORKDIR $HOME/app
WORKDIR relative
RUN example
FROM base
WORKDIR relative
RUN example
WORKDIR /known
CMD node server.js`).stages;
  assert.equal(d.workdirAt(parent!, parent!.instructions.at(-1)!), null);
  assert.equal(d.workdirAt(stage!, stage!.instructions[2]!), null);
  assert.equal(d.workdirAt(stage!, stage!.instructions.at(-1)!), "/known");
});

test("BuildKit continuation skips escaped trailing backslashes", () => {
  const d = docker();
  const text = ["FROM node", "RUN echo a" + "\\", " b", "RUN echo c" + "\\\\", "CMD node server.js"].join("\n");
  assert.deepEqual(d.read(text).instructions.map(i => i.text), ["FROM node", "RUN echo a b", "RUN echo c" + "\\\\", "CMD node server.js"]);
});
