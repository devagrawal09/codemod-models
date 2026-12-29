#!/usr/bin/env node
// Paired check of a fixture directory (tests/fixtures/<name>): `app/` is a Next.js app, `probe.mjs <origin>
// [playwright-core]` prints what a server answers as JSON, and `expected*.json` holds what `next build && next start`
// answered. The expected files are recorded, never written by hand.
//
//   node tests/tools/fixture-parity.mjs <name>            migrate, build, probe the built server, compare
//   node tests/tools/fixture-parity.mjs <name> next       build and probe Next.js itself, compare (drift check)
//   node tests/tools/fixture-parity.mjs <name> record     the same, and write the expected files
//   KEEP=1 keeps the working directory and prints it; COMMANDS=0 skips the app's own commands
//
// `parity.json` in the fixture:
//   variants       [{ expected, env }]: one build and probe each
//   commands       the app's own commands that must pass after the migration, as argument lists
//   noFlags        no flag may match these patterns
//   normalize      [{ at, from, to, why, side? }]: a harmless difference, rewritten in the migrated answers before
//                  comparing (in Next.js's, with side "expected")
//   knownFailing   [{ at, why }]: the expected answer is right and the migration doesn't give it yet; when it does, the
//                  run fails so the entry is removed
//                  Optional exact: {expected, actual} pins both complete values at one literal path.
// `at` is a path in the answers ("nothingHere.text"), with * for one step.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { migrateFixture, run, withBuiltServer } from "./built-fixture.mjs";
import { acceptsDifference, pathMatches } from "./fixture-differences.mjs";

const [name, mode = "start"] = process.argv.slice(2);
assert.ok(name && ["start", "next", "record"].includes(mode), "usage: fixture-parity.mjs <fixture> [start|next|record]");
const fixture = fileURLToPath(new URL(`../fixtures/${name}/`, import.meta.url));
const settings = JSON.parse(readFileSync(join(fixture, "parity.json"), "utf8"));
const work = mkdtempSync(join(tmpdir(), `fixture-parity-${name}-`));
const dir = join(work, "app");

/** Every leaf that differs, as [path, expected, actual]. */
function differences(expected, actual, path = "") {
  if (expected !== null && actual !== null && typeof expected === "object" && typeof actual === "object" && !Array.isArray(expected) && !Array.isArray(actual))
    return [...new Set([...Object.keys(expected), ...Object.keys(actual)])].flatMap((key) => differences(expected[key], actual[key], path ? `${path}.${key}` : key));
  return JSON.stringify(expected) === JSON.stringify(actual) ? [] : [[path, expected, actual]];
}

/** playwright-core where the machine has it, or installed beside the fixture's copy. */
function playwright() {
  if (process.env.PLAYWRIGHT_MODULE) return process.env.PLAYWRIGHT_MODULE;
  const tools = join(work, "tools");
  if (!existsSync(tools)) run(work, "npm", ["install", "--no-audit", "--no-fund", "--prefix", tools, "playwright-core@1.65.1"]);
  run(work, process.execPath, [join(tools, "node_modules/playwright-core/cli.js"), "install", "chromium", "--only-shell"]);
  return join(tools, "node_modules/playwright-core/index.mjs");
}

function probe(origin, env) {
  const args = [join(fixture, "probe.mjs"), origin, ...(settings.browser ? [playwright()] : [])];
  // Async spawn isn't needed: the server is its own process.
  const result = spawnSync(process.execPath, args, { encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 1 << 26 });
  assert.equal(result.status, 0, `probe failed: ${result.stderr}`);
  return JSON.parse(result.stdout);
}

let failed = 0;
try {
  cpSync(join(fixture, "app"), dir, { recursive: true });
  run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
  if (mode === "start") {
    migrateFixture(dir);
    const { issues } = JSON.parse(readFileSync(join(dir, "src/start/report.json"), "utf8"));
    const findings = JSON.stringify(issues) + readFileSync(join(dir, "src/start/REPORT.md"), "utf8");
    for (const pattern of settings.noFlags ?? [])
      if (new RegExp(pattern).test(findings)) { failed++; console.error(`FLAG still raised: ${pattern}`); }
    if (process.env.COMMANDS !== "0") for (const [bin, ...args] of settings.commands ?? []) {
      const result = spawnSync(bin, args, { cwd: dir, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } });
      if (result.status !== 0) { failed++; console.error(`COMMAND failed: ${bin} ${args.join(" ")}\n${result.stdout}${result.stderr}`); }
    }
  }
  for (const { expected: file, env = {} } of settings.variants) {
    const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
    Object.assign(process.env, env);
    try {
      if (mode === "start") run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
      else run(dir, process.execPath, ["node_modules/next/dist/bin/next", "build"]);
      const actual = await withBuiltServer(dir, { framework: mode === "start" ? "start" : "next", ready: settings.ready ?? "/", exactNextNetwork: false }, (origin) => probe(origin, env));
      if (mode === "record") { writeFileSync(join(fixture, file), `${JSON.stringify(actual, null, 2)}\n`); continue; }
      const expected = JSON.parse(readFileSync(join(fixture, file), "utf8"));
      const rewrite = (side, value, path = "") => {
        if (value !== null && typeof value === "object" && !Array.isArray(value))
          return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, rewrite(side, child, path ? `${path}.${key}` : key)]));
        for (const rule of settings.normalize ?? [])
          if ((rule.side ?? "actual") === side && pathMatches(rule.at, path))
            value = JSON.parse(JSON.stringify(value ?? null).replace(new RegExp(rule.from, "g"), rule.to).replace(/,\]$/, "]"));
        return value;
      };
      const found = mode === "start" ? differences(rewrite("expected", expected), rewrite("actual", actual)) : differences(expected, actual);
      const known = mode === "start" ? settings.knownFailing ?? [] : [];
      for (const [path, wanted, got] of found) {
        const entry = known.find(rule => acceptsDifference(rule, path, wanted, got));
        if (entry) { console.log(`known failing: ${path} (${entry.why})`); continue; }
        failed++;
        console.error(`DIFFERENT ${file} ${path}\n  Next.js: ${JSON.stringify(wanted)}\n  ${mode}: ${JSON.stringify(got)}`);
      }
      for (const entry of known)
        if (!found.some(([path]) => entry.exact ? entry.at === path : pathMatches(entry.at, path))) { failed++; console.error(`FIXED ${file} ${entry.at}: remove it from knownFailing`); }
    } finally {
      for (const [key, value] of Object.entries(before)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
} finally {
  if (process.env.KEEP) console.log(`kept ${resolve(dir)}`);
  else rmSync(work, { recursive: true, force: true });
}
console.log(failed ? `${name} (${mode}): ${failed} difference(s)` : `${name} (${mode}): matches`);
process.exitCode = failed ? 1 : 0;
