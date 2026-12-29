import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createRequire } from "node:module";
import { rolldown } from "rolldown";
import { createServer, type Environment, type Plugin } from "vite";

import { appEnv } from "../stand-ins/app-env.ts";
import { migrate } from "./harness.ts";

const env = {
  CONFIG_ENV_BASE: "dummy-from-config",
  NEXT_PUBLIC_CONFIG_ENV_URL: "dummy-public-from-config",
  CONFIG_ENV_COUNT: 17,
  CONFIG_ENV_BOOL: false,
  CONFIG_ENV_DATA: { dummy: true },
  CONFIG_ENV_NULL: null,
  CONFIG_ENV_MISSING: undefined,
  CONFIG_ENV_SERVER_ONLY: "dummy-server-only-marker",
  CONFIG_ENV_UNUSED: "dummy-unused-marker",
};

const client = `export function snapshot(key) {
  const { CONFIG_ENV_UNUSED } = process.env;
  function shadow(process) { return process.env.CONFIG_ENV_UNUSED; }
  return [
    process.env.CONFIG_ENV_BASE,
    process.env.NEXT_PUBLIC_CONFIG_ENV_URL,
    process.env.NEXT_PUBLIC_CONFIG_ENV_FILE,
    process.env.CONFIG_ENV_COUNT,
    process.env.CONFIG_ENV_BOOL,
    process.env.CONFIG_ENV_DATA,
    process.env.CONFIG_ENV_NULL,
    process.env.CONFIG_ENV_MISSING,
    process.env[key],
    CONFIG_ENV_UNUSED,
    shadow({env: {CONFIG_ENV_UNUSED: "local"}}),
  ];
}`;
const server = `export function snapshot(key) {
  return [process.env.CONFIG_ENV_BASE, process.env.CONFIG_ENV_SERVER_ONLY, Reflect.get(process.env, key)];
}`;

test("Next 16.2 evaluates next.config after dotenv and before config env substitutions", () => {
  const root = mkdtempSync(join(tmpdir(), "next-load-config-env-unit-"));
  try {
    writeFileSync(join(root, ".env"), "CFG_OVERLAP=dummy-dotenv\nCFG_FROM_FILE=dummy-file\n");
    writeFileSync(join(root, "next.config.mjs"), `
      export default {
        env: {
          CFG_OVERLAP: "dummy-config",
          CFG_FROM_FILE: "dummy-config-file",
          CFG_CONFIG_ONLY: "dummy-config-only",
          CFG_CONFIG_SNAPSHOT: JSON.stringify([process.env.CFG_OVERLAP, process.env.CFG_FROM_FILE, process.env.CFG_CONFIG_ONLY]),
        },
      };
    `);
    const code = `
      import next from ${JSON.stringify(import.meta.resolve("next/dist/server/config.js"))};
      const { env } = await next.default("phase-production-build", process.cwd());
      console.log(JSON.stringify({
        configSaw: JSON.parse(env.CFG_CONFIG_SNAPSHOT),
        realAfterConfig: [process.env.CFG_OVERLAP, process.env.CFG_FROM_FILE, process.env.CFG_CONFIG_ONLY],
      }));
    `;
    const snapshot = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "--eval", code], {
      cwd: root, env: { CFG_OVERLAP: "dummy-shell" }, encoding: "utf8",
    }));
    assert.deepEqual(snapshot, {
      configSaw: ["dummy-shell", "dummy-file", null],
      realAfterConfig: ["dummy-shell", "dummy-file", null],
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function assertClientAsset(code: string) {
  assert.doesNotMatch(code, /dummy-(?:unused|server-only|private-process)-marker/);
}

test("app config env is compiled for app code, not assigned to the process or shipped as a client define map", async () => {
  const root = mkdtempSync(join(tmpdir(), "next-config-env-unit-"));
  const processValues = {
    CONFIG_ENV_BASE: "dummy-from-process",
    NEXT_PUBLIC_CONFIG_ENV_URL: "dummy-public-from-process",
    NEXT_PUBLIC_CONFIG_ENV_FILE: "dummy-public-from-file",
    CONFIG_ENV_PRIVATE: "dummy-private-process-marker",
  };
  const original = Object.entries(processValues).map(([key]) => [key, process.env[key]] as const);
  Object.assign(process.env, processValues);
  try {
    const require = createRequire(import.meta.url);
    assert.equal(require("next/package.json").version, "16.2.0");
    const { createDefineEnv } = require("next/dist/build/swc/index.js");
    const { defaultConfig } = require("next/dist/server/config-shared.js");
    const next = createDefineEnv({
      config: { ...defaultConfig, env },
      isTurbopack: true, dev: false, distDir: join(root, ".next"), projectPath: root, hasRewrites: false,
      rewrites: { beforeFiles: [], afterFiles: [], fallback: [] },
    });
    const expected = {
      CONFIG_ENV_BASE: env.CONFIG_ENV_BASE,
      NEXT_PUBLIC_CONFIG_ENV_URL: env.NEXT_PUBLIC_CONFIG_ENV_URL,
      NEXT_PUBLIC_CONFIG_ENV_FILE: processValues.NEXT_PUBLIC_CONFIG_ENV_FILE,
      CONFIG_ENV_COUNT: env.CONFIG_ENV_COUNT,
      CONFIG_ENV_BOOL: env.CONFIG_ENV_BOOL,
      CONFIG_ENV_DATA: env.CONFIG_ENV_DATA,
      CONFIG_ENV_SERVER_ONLY: env.CONFIG_ENV_SERVER_ONLY,
      CONFIG_ENV_UNUSED: env.CONFIG_ENV_UNUSED,
    };
    for (const target of ["client", "nodejs", "edge"]) {
      const actual = Object.fromEntries((next[target] as { name: string; value: string }[])
        .filter(({ name }) => /CONFIG_ENV_/.test(name))
        .map(({ name, value }) => [name.slice("process.env.".length), JSON.parse(value)]));
      assert.deepEqual(actual, expected, target);
    }

    const plugin = appEnv({ env }, "app.config.ts");
    const compiled = async (source: string, consumer: "client" | "server") => {
      // The production compiler path, generating assets in memory, not building an app.
      const envPlugin = await plugin.applyToEnvironment!({ config: { isBundled: true, consumer } } as Environment) as Plugin;
      const build = await rolldown({
        input: "snapshot",
        plugins: [
          { name: "fixture", resolveId: (id) => id === "snapshot" ? "\0snapshot" : null, load: (id) => id === "\0snapshot" ? source : null },
          envPlugin,
        ],
        transform: consumer === "client" ? { define: { "process.env": "{}" } } : {},
      });
      try {
        return (await build.generate({ format: "es", sourcemap: true })).output;
      } finally {
        await build.close();
      }
    };
    const read = async (code: string, key: string) => {
      const module = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
      return module.snapshot(key);
    };
    const clientAssets = await compiled(client, "client");
    for (const asset of clientAssets) {
      assertClientAsset(asset.type === "chunk" ? asset.code : asset.source.toString());
    }
    assert.deepEqual(await read(clientAssets[0].code, "CONFIG_ENV_UNUSED"), [
      "dummy-from-config", "dummy-public-from-config", "dummy-public-from-file", 17, false, { dummy: true },
      undefined, undefined, undefined, undefined, "local",
    ]);
    const serverAssets = await compiled(server, "server");
    assert.deepEqual(await read(serverAssets[0].code, "CONFIG_ENV_BASE"), [
      "dummy-from-config", "dummy-server-only-marker", "dummy-from-process",
    ]);
    assert.deepEqual(await read(serverAssets[0].code, "CONFIG_ENV_SERVER_ONLY"), [
      "dummy-from-config", "dummy-server-only-marker", undefined,
    ]);
    assert.equal(process.env.CONFIG_ENV_BASE, "dummy-from-process");
    assert.equal(process.env.CONFIG_ENV_SERVER_ONLY, undefined);

    // Vite also serves a dev asset with *all* entries in its public define map,
    // even when the app never uses them. Exercise the actual unbundled path.
    writeFileSync(join(root, "entry.js"), client);
    const dev = await createServer({
      root, configFile: false, envDir: false, plugins: [plugin],
      environments: { client: { define: { "process.env": "{}" } } },
      server: { middlewareMode: true, ws: false, watch: null },
      optimizeDeps: { noDiscovery: true },
    });
    try {
      const viteEnvAsset = await dev.transformRequest("/@vite/env");
      const appAsset = await dev.transformRequest("/entry.js");
      assert.ok(viteEnvAsset && appAsset);
      assertClientAsset(viteEnvAsset.code);
      assertClientAsset(appAsset.code);
      assert.doesNotMatch(viteEnvAsset.code, /dummy-from-config|dummy-public-from-config/);
      assert.match(appAsset.code, /dummy-from-config/);
    } finally {
      await dev.close();
    }
  } finally {
    for (const [key, value] of original) value === undefined ? delete process.env[key] : process.env[key] = value;
    rmSync(root, { recursive: true, force: true });
  }
});

test("app config env rejects the same reserved non-null keys as Next 16.2", () => {
  const require = createRequire(import.meta.url);
  const { getNextConfigEnv } = require("next/dist/lib/static-env.js");
  for (const key of ["NODE_ENV", "node_dummy", "__DUMMY", "NEXT_RUNTIME"]) {
    const config = { env: { [key]: "dummy" }, configFileName: "app.config.ts" };
    const message = new RegExp(`The key "${key}" under "env" in app\\.config\\.ts is not allowed`);
    assert.throws(() => getNextConfigEnv(config), message);
    assert.throws(() => appEnv(config, "app.config.ts"), message);
  }
  const config = { env: { NODE_ENV: undefined, NEXT_RUNTIME: null, "__": "dummy", next_runtime: "dummy" } };
  assert.doesNotThrow(() => getNextConfigEnv(config));
  assert.doesNotThrow(() => appEnv(config, "app.config.ts"));
});

test("the generated Vite config passes the evaluated app config to the env plugin after dotenv loading", async () => {
  const out = await migrate({
    "next.config.mjs": `export default async () => ({ env: { CONFIG_ENV_BASE: process.env.CONFIG_ENV_FROM_FILE } });\n`,
  });
  const config = out["vite.config.ts"]!;
  assert.match(out["app.config.ts"]!, /env:\s*\{\s*CONFIG_ENV_BASE:\s*process\.env\.CONFIG_ENV_FROM_FILE/);
  assert.match(config, /import \{ appEnv \} from "\.\/src\/start\/app-env"/);
  assert.match(config, /appEnv\(appConfig as \{ env\?: Record<string, unknown> \}, "app\.config\.ts"\)/);
  assert.ok(config.indexOf('import "./src/start/load-env"') < config.indexOf('await import("./app.config")'));
});
