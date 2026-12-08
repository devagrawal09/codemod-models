import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { websocketClient } from "../src/index.ts";

const [facts] = websocketClient().security();

test("the verification switches select the documented sslopt argument, not the URL or connect kwargs", () => {
  assert.deepEqual(facts!.library, { name: "websocket-client", ecosystem: "pypi", modules: ["websocket"], modeledFor: "1.x" });
  const positions = {
    create_connection: -1,
    "_core.create_connection": -1,
    WebSocket: 2,
    "_core.WebSocket": 2,
    "WebSocketApp().run_forever": 1,
    "_app.WebSocketApp().run_forever": 1,
  };
  for (const [api, arg] of Object.entries(positions)) {
    const switches = facts!.switches!.filter((item) => item.api === api);
    assert.deepEqual(switches.map((item) => item.arg), ["cert_reqs", "check_hostname", "ssl_version"].map((key) => ({ arg, option: ["sslopt", key] })));
    assert.ok(Array.isArray(switches[0]!.unsafe) && switches[0]!.unsafe.includes("ssl.CERT_NONE"));
    assert.deepEqual(switches[1]!.unsafe, [false]);
    assert.equal(switches[2]!.concern, "tls-version");
  }
  assert.equal(facts!.switches!.length, 3 * Object.keys(positions).length);
});

test("WSS defaults verify certificates and hostnames without promising a negotiated algorithm", () => {
  for (const op of facts!.crypto!) {
    assert.equal(op.protocol, "TLS");
    assert.equal(op.operation, "tls-config");
    assert.equal(op.algorithm, undefined);
    assert.match(op.note!, /ssl\.PROTOCOL_TLS_CLIENT, ssl\.CERT_REQUIRED and hostname checking by default/);
    assert.match(op.note!, /supplied SSLContext/);
  }
  assert.equal(facts!.crypto!.length, 8);
  assert.match(facts!.crypto!.find((op) => op.api === "WebSocket().connect")!.note!, /sslopt saved by the constructor/);
  assert.ok(facts!.inert!.includes("WebSocketApp"));
});

test("Python pass resolves aliases, re-exports and receiver methods without matching local lookalikes", () => {
  const cli = process.env.CODEMOD_BIN;
  assert.ok(cli, "set CODEMOD_BIN to the codemod 2.1 CLI");
  const here = fileURLToPath(new URL(".", import.meta.url));
  const home = mkdtempSync(join(tmpdir(), "codemod-models-"));
  try {
    const env = { ...process.env, RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"), CARGO_HOME: process.env.CARGO_HOME ?? join(homedir(), ".cargo"), HOME: home, XDG_DATA_HOME: join(home, "data"), XDG_CONFIG_HOME: join(home, "config"), XDG_CACHE_HOME: join(home, "cache"), XDG_STATE_HOME: join(home, "state"), CODEMOD_RUN_STORE_DIR: join(home, "runs"), DO_NOT_TRACK: "1", DISABLE_ANALYTICS: "1", CODEMOD_LAUNCHER: "0", CI: "1", NO_COLOR: "1" };
    const result = spawnSync(cli, ["--disable-analytics", "workflow", "run", "-w", join(here, "probe.ts"), "--target", join(here, "fixtures"), "--dry-run", "--no-interactive", "--format", "jsonl"], { env, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const finished = result.stdout.split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line)).find((event) => event.event === "run_finished");
    assert.deepEqual(finished?.output, {
      failures: [],
      outputs: [{
        models: ["websocket-client"],
        missing: [],
        uses: [
          [8, "create_connection"], [9, "create_connection"], [17, "_core.WebSocket"], [18, "_core.WebSocket().connect"],
          [22, "_app.WebSocketApp().run_forever"], [26, "create_connection"], [27, "create_connection"],
        ].map(([line, api]) => ({
          line, api: `websocket-client.${api}`, operation: "tls-config", protocol: "TLS", proposed: "needs_validation", algorithm: null,
        })),
      }],
    });
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
