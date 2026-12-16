import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { get } from "node:http";
import { createServer } from "node:net";
import { once } from "node:events";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const workflow = fileURLToPath(new URL("../../", import.meta.url));
const cli = process.env.CODEMOD_CLI ?? fileURLToPath(new URL("../../../../node_modules/.bin/codemod", import.meta.url));

export function run(cwd, bin, args) {
  const r = spawnSync(bin, args, {
    cwd, stdio: ["ignore", process.stderr, process.stderr],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  assert.equal(r.status, 0, `${bin} ${args.join(" ")}: ${r.error ?? r.signal ?? r.status}`);
}

export function buildNext(dir) {
  run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
  run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"]);
}

/**
 * The formatter config a fixture gets when it sets none up: deliberately unlike how the migration writes
 * (no semicolons, single quotes, tabs, print width 60, CRLF, trailing commas, no bracket spacing), so a
 * built test fails wherever the migration, a stand-in or a generated plugin finds code by its layout.
 * NEXT_TO_START_FORMAT=none migrates the fixtures unformatted instead (the fast suite's case).
 */
export const ALTERNATE_PRETTIER = {
  semi: false, singleQuote: true, jsxSingleQuote: true, useTabs: true, printWidth: 60, endOfLine: "crlf",
  trailingComma: "all", arrowParens: "avoid", bracketSpacing: false, quoteProps: "consistent",
};
const FORMATTERS = ["prettier", "@biomejs/biome", "oxfmt"];

/** Give the fixture at `dir` prettier with ALTERNATE_PRETTIER, unless it sets up a formatter itself. */
export function withAlternateFormatter(dir) {
  if (process.env.NEXT_TO_START_FORMAT === "none") return;
  const manifest = JSON.parse(readFileSync(resolve(dir, "package.json"), "utf8"));
  if (FORMATTERS.some((name) => manifest.devDependencies?.[name] ?? manifest.dependencies?.[name])) return;
  run(dir, "npm", ["install", "--no-audit", "--no-fund", "--save-dev", "prettier@3.6.2"]);
  if (!existsSync(resolve(dir, ".prettierrc"))) writeFileSync(resolve(dir, ".prettierrc"), JSON.stringify(ALTERNATE_PRETTIER, null, 2));
}

/**
 * Set the generated vite.config's runtimeFiles settings, found by parsing (the config is formatted as the
 * app formats): throws if there is no `const runtimeFiles = {...}`.
 */
export async function setRuntimeFiles(config, { limit = 256, warn = false, include = [] } = {}) {
  const { parseAst } = await import("rolldown/parseAst");
  const text = readFileSync(config, "utf8");
  const declarator = parseAst(text, { lang: "ts" }).body
    .flatMap((statement) => (statement.type === "VariableDeclaration" ? statement.declarations : []))
    .find((d) => d.id?.type === "Identifier" && d.id.name === "runtimeFiles");
  if (!declarator?.init) throw new Error(`${config} has no const runtimeFiles = {...}`);
  const settings = `{ maxFilesPerDirectory: ${limit}, include: ${JSON.stringify(include)} as string[], onLimit: ${JSON.stringify(warn ? "warn" : "error")} as "error" | "warn" }`;
  writeFileSync(config, text.slice(0, declarator.init.start) + settings + text.slice(declarator.init.end));
}

export function migrateFixture(dir) {
  withAlternateFormatter(dir);
  run(dir, resolve(cli), [
    "workflow", "run", "-w", workflow, "-t", dir,
    "--param", "install=false",
    "--allow-dirty", "--no-interactive", "--disable-analytics",
  ]);
}

export function buildMigrated(dir) {
  migrateFixture(dir);
  run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
}

/** Run every probe against the same production server, or opt into Vite dev. */
export async function withBuiltServer(dir, { framework, ready = "/", onServerLog, cwd = dir, exactNextNetwork = false }, check) {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((done) => socket.close(done));
  const origin = `http://127.0.0.1:${port}`;
  const entry = framework === "next"
    ? ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)]
    : framework === "dev" || framework === "preview"
      ? ["node_modules/vite/bin/vite.js", framework, "--host", "127.0.0.1", "--strictPort", "--port", String(port)]
      : [resolve(dir, ".output/server/index.mjs")];
  const server = spawn(process.execPath, entry, {
    cwd,
    stdio: ["ignore", exactNextNetwork ? "pipe" : process.stderr, onServerLog ? "pipe" : process.stderr],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", PORT: String(port), HOST: "127.0.0.1", NITRO_HOST: "127.0.0.1" },
  });
  const exited = once(server, "exit");
  let nextLog = "";
  server.stdout?.setEncoding("utf8").on("data", (text) => {
    process.stderr.write(text);
    nextLog += text;
  });
  server.stderr?.setEncoding("utf8").on("data", (text) => {
    process.stderr.write(text);
    onServerLog(text);
  });
  try {
    for (let tries = 0;; tries++) {
      try {
        if (exactNextNetwork && !nextLog.split(/\r?\n/).some(line => line.trim().match(/^-\s+Network:\s+(\S+)$/)?.[1] === origin))
          throw new Error(`Next did not announce the exact loopback Network address ${origin}`);
        await (await fetch(`${origin}${ready}`, { signal: AbortSignal.timeout(framework === "dev" ? 15000 : 1000) })).text();
        break;
      } catch (e) {
        if (tries === 60 || server.exitCode !== null || server.signalCode !== null) throw e;
        await delay(150);
      }
    }
    return await check(origin);
  } finally {
    if (server.pid && server.exitCode === null && server.signalCode === null) server.kill("SIGTERM");
    // Close only the process this harness started, even if graceful shutdown stalls.
    const stop = setTimeout(() => server.pid && server.kill("SIGKILL"), 7000);
    try { await exited; } finally { clearTimeout(stop); }
  }
}

/** Fetch without following redirects; preserve observable chunks and their order. */
export async function request(origin, path, { headers = {}, ...options } = {}) {
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  const response = await fetch(new URL(path, origin), {
    redirect: "manual", signal: AbortSignal.timeout(15_000), ...options,
    headers: { "accept-encoding": "identity", ...headers },
  });
  const first = elapsed();
  const chunks = [];
  const decoder = new TextDecoder();
  if (response.body) {
    for await (const chunk of response.body) chunks.push({ at: elapsed(), text: decoder.decode(chunk, { stream: true }) });
    const rest = decoder.decode();
    if (rest) chunks.push({ at: elapsed(), text: rest });
  }
  return {
    status: response.status, headers: Object.fromEntries(response.headers),
    body: chunks.map(({ text }) => text).join(""), chunks, first, end: elapsed(),
  };
}

/** Send the request target as written, without Fetch/URL path normalization. */
export function rawRequest(origin, path) {
  return new Promise((resolve, reject) => {
    const req = get(origin, { path }, res => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", chunk => { body += chunk; });
      res.on("error", reject);
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.setTimeout(15_000, () => req.destroy(new Error("request timed out")));
    req.on("error", reject);
  });
}
