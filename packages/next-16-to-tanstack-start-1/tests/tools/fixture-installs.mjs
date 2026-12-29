// Cache only the initial install of synthetic fixtures, never the codemod's
// lock refresh/frozen install or a test whose subject is npm. The shared seed
// is a read-only archive. Each fixture extracts a private writable tree, so
// installing the formatter and migrating cannot mutate another fixture's deps.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync,
  rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(import.meta.url);
const args = ["install", "--no-audit", "--no-fund"];
const registryRange = /^[\d*~^xX<>= |.+-][\d*~^xX<>= |.+\w-]*$/;
const installHooks = /^(preinstall|install|postinstall|prepare|preprepare|postprepare|prepublish|dependencies)$/;
const names = ["node_modules", "package-lock.json"];
const versions = new Map();

function run(cwd, bin, argv) {
  const result = spawnSync(bin, argv, {
    cwd, stdio: ["ignore", process.stderr, process.stderr],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  assert.equal(result.status, 0, `${bin} ${argv[0]}: ${result.error ?? result.signal ?? result.status}`);
}

function seedKey(cwd, cache) {
  if (!cache || relative(tmpdir(), cwd).split(sep)[0] === ".." || existsSync(join(cwd, "node_modules"))) return null;
  // npm resolves local links, workspaces, links in a lock and project config
  // relative to cwd; those fixtures need the ordinary install at that cwd.
  for (let dir = cwd; dir !== dirname(dir); dir = dirname(dir)) {
    if (existsSync(join(dir, ".npmrc")) || existsSync(join(dir, "npm-shrinkwrap.json"))) return null;
    if (dir === cwd) continue;
    if (existsSync(join(dir, "package.json"))) return null;
  }
  const input = readFileSync(join(cwd, "package.json"), "utf8");
  const manifest = JSON.parse(input);
  if (!manifest.private || manifest.workspaces || manifest.overrides || manifest.os || manifest.cpu || manifest.libc ||
    Object.keys(manifest.scripts ?? {}).some((script) => installHooks.test(script))) return null;
  for (const kind of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
    if (Object.values(manifest[kind] ?? {}).some((version) => typeof version !== "string" || !registryRange.test(version))) return null;
  }
  const lockFile = join(cwd, "package-lock.json");
  const lock = existsSync(lockFile) ? readFileSync(lockFile, "utf8") : null;
  if (lock && Object.values(JSON.parse(lock).packages ?? {}).some((entry) => entry.link || /^(?:file|link):/.test(entry.resolved ?? ""))) return null;
  const { name, ...unnamed } = manifest;
  const npmPath = process.env.PATH ?? "";
  if (!versions.has(npmPath)) versions.set(npmPath, execFileSync("npm", ["--version"], { encoding: "utf8" }).trim());
  const npmConfig = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^npm_config_/i.test(key)).sort());
  const runtime = [process.platform, process.arch, process.version, versions.get(npmPath), process.env.NODE_ENV, npmConfig];
  // A generated lock's root name is bookkeeping, not part of the resolution.
  // Incoming locks are keyed by exact bytes and never rewritten.
  const key = createHash("sha256").update(JSON.stringify([args, runtime, lock ? manifest : unnamed, lock])).digest("hex");
  return { key, name, locked: Boolean(lock) };
}

function setLockName(file, name) {
  const lock = JSON.parse(readFileSync(file, "utf8"));
  if (name === undefined) delete lock.name;
  else lock.name = name;
  if (lock.packages?.[""]) {
    if (name === undefined) delete lock.packages[""].name;
    else lock.packages[""].name = name;
  }
  writeFileSync(file, `${JSON.stringify(lock, null, 2)}\n`);
}

export function installFixture(cwd) {
  const cache = process.env.SUITE_INSTALL_SEEDS;
  const original = seedKey(cwd, cache);
  if (!original) {
    run(cwd, "npm", args);
    return;
  }
  const { key, name, locked } = original;
  const entry = join(cache, key);
  if (!existsSync(entry)) {
    run(cwd, "flock", ["--exclusive", join(cache, `${key}.lock`), process.execPath, here, "seed", cwd, cache, key]);
  }
  if (!existsSync(entry)) {
    console.error("fixture install seed budget full; installing privately");
    run(cwd, "npm", args);
    return;
  }
  const meta = JSON.parse(readFileSync(join(entry, "entry.json"), "utf8"));
  const archive = join(entry, "fixture.tar");
  assert.equal(meta.key, key, "shared install key mismatch");
  assert.equal(meta.bytes, statSync(archive).size, "partial shared fixture install");
  run(cwd, "tar", ["-xf", archive]);
  if (!locked && name !== meta.name) {
    setLockName(join(cwd, "package-lock.json"), name);
    const hidden = join(cwd, "node_modules/.package-lock.json");
    if (existsSync(hidden)) setLockName(hidden, name);
  }
  console.error(`reused fixture install ${key.slice(0, 12)}`);
}

if (process.argv[1] === here) {
  const [mode, cwd, cache, key] = process.argv.slice(2);
  assert.ok(/^[a-f0-9]{64}$/.test(key), "invalid fixture install key");
  const entry = join(cache, key);
  if (mode === "seed") {
    if (!existsSync(entry)) {
      const input = seedKey(cwd, cache);
      assert.equal(input?.key, key, "fixture install inputs changed under the lock");
      const stage = mkdtempSync(join(tmpdir(), "dependency-seed-"));
      const app = join(stage, "app");
      const seed = join(stage, "seed");
      try {
        mkdirSync(app);
        mkdirSync(seed);
        const manifest = join(cwd, "package.json");
        copyFileSync(manifest, join(app, "package.json"));
        if (input.locked) copyFileSync(join(cwd, "package-lock.json"), join(app, "package-lock.json"));
        run(app, "npm", args);
        assert.deepEqual(readFileSync(join(app, "package.json")), readFileSync(manifest), "npm changed the fixture manifest");
        const archive = join(seed, "fixture.tar");
        run(app, "tar", ["-cf", archive, ...names]);
        const bytes = statSync(archive).size;
        writeFileSync(join(seed, "entry.json"), JSON.stringify({ key, bytes, name: input.name }));
        chmodSync(archive, 0o444);
        chmodSync(join(seed, "entry.json"), 0o444);
        // Serialize only publication (not npm work for distinct keys).
        run(app, "flock", ["--exclusive", join(cache, "capacity.lock"), process.execPath, here, "publish", seed, cache, key]);
      } finally {
        rmSync(stage, { recursive: true, force: true });
      }
    }
  } else if (mode === "publish") {
    const used = readdirSync(cache).filter((name) => /^[a-f0-9]{64}$/.test(name))
      .reduce((total, name) => total + statSync(join(cache, name, "fixture.tar")).size, 0);
    if (used + statSync(join(cwd, "fixture.tar")).size <= Number(process.env.SUITE_INSTALL_SEED_GIB) * 1024 ** 3) renameSync(cwd, entry);
  } else {
    throw new Error(`unknown install seed step: ${mode}`);
  }
}
