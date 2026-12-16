// Opt in: downloads dependencies and builds the generated Nitro server.
// NEXT_TO_START_HTTP=1 node --test tests/runtime-parity.test.ts
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdtempSync, readFileSync, rmSync, statfsSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const workflow = fileURLToPath(new URL("..", import.meta.url));
const fixture = fileURLToPath(new URL("./fixtures/runtime-parity/", import.meta.url));
const cli = join(workflow, "../../node_modules/.bin/codemod");
type Probe = { url: string; status: number; type?: string; location?: string; cache?: string; body?: string };
const cases: Record<string, Probe[]> = JSON.parse(readFileSync(join(fixture, "expected.json"), "utf8"));

function diskCheck(path: string) {
  const { bavail, bsize } = statfsSync(path);
  assert.ok(bavail * bsize >= 22 * 1024 ** 3, "need 22 GiB free for real installs/builds");
}

test("built Start handles basePath, a server not-found and static metadata in both slash modes", {
  skip: process.env.NEXT_TO_START_HTTP ? false : "builds a real server: set NEXT_TO_START_HTTP=1",
  timeout: 600_000,
}, async () => {
  const cwd = mkdtempSync(join(tmpdir(), "next-start-http-"));
  const env: NodeJS.ProcessEnv = { ...process.env, CI: "true", NEXT_TELEMETRY_DISABLED: "1" };
  const run = (command: string, args: string[]) => {
    const result = spawnSync(command, args, { cwd, env, encoding: "utf8", timeout: 240_000 });
    assert.equal(result.status, 0, `${command} ${args.join(" ")}: ${result.error ?? ""}\n${(result.stdout + result.stderr).slice(-6000)}`);
  };
  try {
    cpSync(fixture, cwd, { recursive: true });
    diskCheck(cwd);
    run("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"]);
    run("git", ["init", "-q"]);
    run("git", ["add", "."]);
    run("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", "fixture"]);
    diskCheck(cwd);
    run(cli, ["workflow", "run", "-w", workflow, "-t", ".", "--no-interactive", "--param", "install=false", "--disable-analytics"]);

    for (const [trailing, probes] of Object.entries(cases)) {
      env.FIXTURE_TRAILING_SLASH = trailing;
      diskCheck(cwd);
      run("npm", ["run", "build"]);
      // Pick a loopback-only ephemeral port, then let Nitro bind it.
      const reserve = createServer().listen(0, "127.0.0.1");
      await once(reserve, "listening");
      const { port } = reserve.address() as AddressInfo;
      await new Promise<void>((resolve, reject) => reserve.close(err => err ? reject(err) : resolve()));
      const server = spawn(process.execPath, [".output/server/index.mjs"], {
        cwd, env: { ...env, NITRO_HOST: "127.0.0.1", NITRO_PORT: String(port) },
      });
      let logs = "";
      server.stdout.on("data", chunk => { logs += chunk; });
      server.stderr.on("data", chunk => { logs += chunk; });
      const closed = once(server, "close");
      const get = (path: string) => fetch(`http://127.0.0.1:${port}${path}`, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
      try {
        let ready = false;
        for (let n = 0; n < 150 && server.exitCode === null; n++) {
          const response = await get("/docs").catch(() => null);
          if (response) { await response.body?.cancel(); ready = true; break; }
          await delay(100);
        }
        assert.ok(ready, logs);
        let asset: string | undefined;
        for (const probe of probes) {
          const response = await get(probe.url);
          const label = `trailingSlash=${trailing} ${probe.url}`;
          assert.equal(response.status, probe.status, label);
          assert.equal(response.headers.get("location"), probe.location ?? null, label);
          assert.equal(response.headers.get("content-type"), probe.type ?? null, label);
          if (probe.location) assert.equal(response.headers.get("refresh"), `0;url=${probe.location}`, label);
          if (probe.cache) assert.equal(response.headers.get("cache-control"), probe.cache, label);
          const html = await response.text();
          if (probe.body) assert.ok(html.includes(probe.body), label);
          if (response.ok) asset ??= html.match(/["'](\/docs\/assets\/[^"']+\.js)["']/)?.[1];
        }
        assert.ok(asset, "HTML names a prefixed Vite asset");
        const js = await get(asset);
        assert.equal(js.status, 200, asset);
        assert.match(js.headers.get("content-type") ?? "", /javascript/);
        await js.body?.cancel();
      } finally {
        server.kill("SIGTERM");
        await closed;
      }
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
