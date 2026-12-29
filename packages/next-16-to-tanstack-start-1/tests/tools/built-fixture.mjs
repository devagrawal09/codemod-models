import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { get } from "node:http";
import { lookup } from "node:dns/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { installFixture } from "./fixture-installs.mjs";
import { withQuietProbe } from "./quiet-probe.mjs";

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
  installFixture(dir);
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
export function withBuiltServer(dir, options, check) {
  return withQuietProbe(() => probeServer(dir, options, check));
}

async function probeServer(dir, { framework, ready = "/", readyTimeout, onServerLog, onServerOutput, cwd = dir, exactNextNetwork = false, nextLocalhost = false }, check) {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((done) => socket.close(done));
  // Next normalizes 127.0.0.1 to localhost in NextURL, turning an
  // otherwise internal middleware rewrite into another HTTP request.
  const host = nextLocalhost && (framework === "next" || framework === "next-dev") ? "localhost" : "127.0.0.1";
  const origin = `http://${host}:${port}`;
  // Next binds to the first localhost address. Undici may instead pick IPv4.
  const readyOrigin = host === "localhost" && (await lookup(host)).family === 6 ? `http://[::1]:${port}` : origin;
  const entry = framework === "next" || framework === "next-dev"
    ? ["node_modules/next/dist/bin/next", framework === "next" ? "start" : "dev", "-H", host, "-p", String(port)]
    : framework === "dev" || framework === "preview"
      ? ["node_modules/vite/bin/vite.js", framework, "--host", "127.0.0.1", "--strictPort", "--port", String(port)]
      : [resolve(dir, ".output/server/index.mjs")];
  // On macOS this restricts the server (and its children) to loopback connections.
  const profile = '(version 1) (allow default) (deny network-outbound) (allow network-outbound (remote ip "localhost:*"))';
  const isolated = process.platform === "darwin" && process.env.NEXT_TO_START_LOOPBACK_ONLY === "1";
  // Readiness relies on the exact address in the child's output.
  const env = { ...process.env, NO_COLOR: "1", NEXT_TELEMETRY_DISABLED: "1", PORT: String(port), HOST: "127.0.0.1", NITRO_HOST: "127.0.0.1" };
  delete env.FORCE_COLOR;
  const server = spawn(isolated ? "sandbox-exec" : process.execPath, isolated ? ["-p", profile, process.execPath, ...entry] : entry, {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
    env,
  });
  const exited = once(server, "exit");
  // Everything the server prints, to tell that it (not another process on a reused port) is listening.
  let serverLog = "";
  const missingTypes = new AbortController();
  function record(text) {
    serverLog += text;
    // Next prints the missing-types warning before either installing the
    // dependencies itself or stopping. Only the manual-install prompt is
    // fatal; the opt-in stock controls exercise the automatic bootstrap.
    if (framework === "next-dev" && /Please install typescript, @types\/react, and @types\/node by running:/.test(serverLog)) {
      missingTypes.abort(new Error(`${framework} could not start: required TypeScript or @types packages are missing (see server log)`));
    }
  }
  server.stdout.setEncoding("utf8").on("data", (text) => {
    process.stderr.write(text);
    record(text);
    onServerOutput?.(text);
  });
  server.stderr.setEncoding("utf8").on("data", (text) => {
    process.stderr.write(text);
    record(text);
    onServerLog?.(text);
  });
  const alive = () => server.exitCode === null && server.signalCode === null;
  const isDev = framework === "dev" || framework === "next-dev";
  // Vite can spend more than the old 9-second polling budget compiling its cold config.
  // Extend only the wait for the child's announcement, not the request retry budget.
  const devAnnouncementDeadline = Date.now() + 60_000;
  try {
    let firstResponse;
    for (let tries = 0;;) {
      try {
        missingTypes.signal.throwIfAborted();
        if (exactNextNetwork && !serverLog.split(/\r?\n/).some(line => line.trim().match(/^-\s+Network:\s+(\S+)$/)?.[1] === origin))
          throw new Error(`Next did not announce the exact loopback Network address ${origin}`);
        // Ready only once this process has announced this origin: a port freed for it can be taken by
        // another process first (a busy machine reuses ports fast), and then an answer on the port is
        // that process's, while this one failed to listen.
        if (!serverLog.includes(origin)) throw new Error(`${framework} (pid ${server.pid}) hasn't announced ${origin}`);
        if (!alive()) throw new Error(`${framework} (pid ${server.pid}) exited`);
        const response = await fetch(`${readyOrigin}${ready}`, {
          signal: AbortSignal.any([missingTypes.signal, AbortSignal.timeout(readyTimeout ?? (framework === "dev" || framework === "next-dev" ? 60000 : 1000))]),
        });
        firstResponse = { status: response.status, headers: response.headers, body: await response.text() };
        break;
      } catch (e) {
        missingTypes.signal.throwIfAborted();
        if (!alive()) throw e;
        if (isDev && !serverLog.includes(origin)) {
          if (Date.now() >= devAnnouncementDeadline) throw e;
        } else if (tries++ === 60) throw e;
        await delay(150);
      }
    }
    console.error(`[built-fixture] ${framework} pid ${server.pid} serving ${origin}`);
    const result = await check(origin, { pid: server.pid, firstResponse });
    // Every answer the check saw came from this process only if it's still the one listening.
    if (!alive()) throw new Error(`${framework} (pid ${server.pid}) exited during the check: answers on ${origin} may have come from another process`);
    return result;
  } finally {
    if (server.pid && server.exitCode === null && server.signalCode === null) server.kill("SIGTERM");
    // Close only the process this harness started, even if graceful shutdown stalls.
    const stop = setTimeout(() => server.pid && server.kill("SIGKILL"), 7000);
    try { await exited; } finally { clearTimeout(stop); }
  }
}

/**
 * Boot the built server at `dir` `boots` times and ask for `paths` from before its port opens until 500ms
 * after it announces itself, on one keep-alive agent per boot (a few sockets each, so a shared machine's
 * ports aren't used up). Returns the counts and any answer whose body `leak` matches.
 */
export function bootRace(dir, options) {
  return withQuietProbe(() => probeBootRace(dir, options));
}

async function probeBootRace(dir, { boots, paths, leak, cwd = dir }) {
  const { Agent, request: send } = await import("node:http");
  const totals = { boots: 0, answered: 0, early: 0, leaks: [] };
  for (let boot = 0; boot < boots; boot++) {
    const socket = createServer();
    socket.listen(0, "127.0.0.1");
    await once(socket, "listening");
    const { port } = socket.address();
    await new Promise((done) => socket.close(done));
    let log = "";
    let announced = 0;
    const server = spawn(process.execPath, [resolve(dir, ".output/server/index.mjs")], {
      cwd, stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", NITRO_HOST: "127.0.0.1" },
    });
    const exited = once(server, "exit");
    const seen = (text) => {
      log += text;
      if (!announced && log.includes(`http://127.0.0.1:${port}`)) announced = Date.now();
    };
    server.stdout.setEncoding("utf8").on("data", seen);
    server.stderr.setEncoding("utf8").on("data", seen);
    const agent = new Agent({ keepAlive: true, maxSockets: 2 });
    const ask = (path) => new Promise((done) => {
      const req = send({ host: "127.0.0.1", port, path, agent }, (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { body += chunk; });
        res.on("end", () => done({ status: res.statusCode, body }));
        res.on("error", () => done(null));
      });
      req.setTimeout(5000, () => req.destroy());
      req.on("error", () => done(null));
      req.end();
    });
    const start = Date.now();
    try {
      while (!(announced && Date.now() - announced > 500) && Date.now() - start < 20000 && server.exitCode === null) {
        for (const path of paths) {
          const answer = await ask(path);
          if (!answer) continue;
          totals.answered++;
          if (!announced) totals.early++;
          if (leak.test(answer.body)) totals.leaks.push({ boot, pid: server.pid, path, status: answer.status, announced: Boolean(announced) });
        }
        await delay(10);
      }
      assert.ok(announced, `boot ${boot} (pid ${server.pid}) never announced ${port}: ${log.slice(-400)}`);
    } finally {
      agent.destroy();
      if (server.exitCode === null) server.kill("SIGTERM");
      const stop = setTimeout(() => server.kill("SIGKILL"), 7000);
      try { await exited; } finally { clearTimeout(stop); }
    }
    totals.boots++;
  }
  return totals;
}

/** Fetch without following redirects; preserve observable chunks and their order. */
/** Whether fetch failed at the connection, before any response: the socket closed or was reset. */
function isConnectionError(error) {
  const code = error?.cause?.code ?? error?.code;
  return code === "UND_ERR_SOCKET" || code === "ECONNRESET";
}

/**
 * fetch, tried a second time when the connection fails before any response on a GET or HEAD: a reused keep-alive
 * socket the server closed as the client sent on it ("other side closed", seen only on a loaded machine). Not a
 * refusal closing it: after a refused POST with an unread body, the built server keeps the connection, as Next.js's
 * does (measured). Never retried: another method, a status or a body. A second connection failure fails with both
 * errors.
 */
export async function fetchRetryingConnection(input, init = {}) {
  const method = (init.method ?? "GET").toUpperCase();
  try {
    return await fetch(input, init);
  } catch (first) {
    if ((method !== "GET" && method !== "HEAD") || !isConnectionError(first)) throw first;
    try {
      return await fetch(input, init);
    } catch (second) {
      const describe = (error) => `${error?.message ?? error} (${error?.cause?.code ?? error?.code ?? "no code"}: ${error?.cause?.message ?? ""})`;
      throw new Error(`the connection failed twice: ${describe(first)}; then ${describe(second)}`, { cause: second });
    }
  }
}

export async function request(origin, path, { headers = {}, ...options } = {}) {
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  const response = await fetchRetryingConnection(new URL(path, origin), {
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
