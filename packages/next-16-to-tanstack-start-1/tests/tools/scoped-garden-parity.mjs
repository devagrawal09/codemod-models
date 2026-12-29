// Production source/target browser comparison; requires CHROME and a local CLI.
// Set SCOPED_GARDEN_TMPDIR for app scratch and npm_config_offline=true for an offline run.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { withBuiltServer } from "./built-fixture.mjs";

const workflow = fileURLToPath(new URL("../..", import.meta.url));
const fixture = resolve(workflow, "tests/fixtures/scoped-garden");
const cli = process.env.CODEMOD_CLI ?? resolve(workflow, "../../node_modules/.bin/codemod");
assert.ok(process.env.CHROME, "set CHROME to an installed Chromium executable");
const work = mkdtempSync(resolve(process.env.SCOPED_GARDEN_TMPDIR ?? tmpdir(), "scoped-garden-"));
const source = resolve(work, "source");
const target = resolve(work, "target");
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };

function run(cwd, command, args, capture = false, extra = {}) {
  const result = spawnSync(command, args, {
    cwd, env: { ...env, ...extra }, encoding: "utf8", timeout: 420_000,
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  assert.equal(result.status, 0, `${command} ${args.join(" ")}: ${result.error ?? result.signal ?? result.status}`);
  return result.stdout;
}

try {
  cpSync(fixture, source, { recursive: true });
  cpSync(fixture, target, { recursive: true });
  if (process.argv.includes("--wrapped")) {
    for (const dir of [source, target]) {
      const pkg = JSON.parse(readFileSync(resolve(dir, "package.json"), "utf8"));
      pkg.dependencies["next-intl"] = "4.14.9";
      writeFileSync(resolve(dir, "package.json"), JSON.stringify(pkg));
      copyFileSync(resolve(dir, "control/wrapped-config.ts.txt"), resolve(dir, "next.config.ts"));
      cpSync(resolve(fixture, "../intl-extension-boundary/i18n"), resolve(dir, "i18n"), { recursive: true });
    }
  }
  run(source, "npm", ["install", "--no-audit", "--no-fund"]);
  copyFileSync(resolve(source, "control/compiler-counterexample.cjs.txt"), resolve(source, "control/compiler-counterexample.cjs"));
  run(source, process.execPath, ["control/compiler-counterexample.cjs"]);
  run(source, "npm", ["run", "build"]);
  const expected = resolve(work, "source.json");
  await withBuiltServer(source, { framework: "next" }, async base => {
    writeFileSync(expected, run(source, process.execPath, ["check/browser.cjs"], true, { BASE_URL: base }));
  });
  run(target, "npm", ["install", "--no-audit", "--no-fund"]);
  run(target, cli, ["workflow", "run", "-w", workflow, "-t", target, "--allow-dirty",
    "--no-interactive", "--disable-analytics", "--param", "install=false", "--param", "finalize=false"]);
  run(target, "npm", ["install", "--no-audit", "--no-fund"]);
  run(target, "npm", ["run", "build"]);
  run(target, process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit"]);
  await withBuiltServer(target, { framework: "start" }, async base => {
    run(target, process.execPath, ["check/browser.cjs"], false, { BASE_URL: base, COMPARE_WITH: expected });
  });
  // The real compiler must pick up a normal edit. A comment with the old
  // tag is not a second style and must not affect the matching selector.
  const component = resolve(target, "components/Amber.tsx");
  const text = readFileSync(component, "utf8");
  const start = text.indexOf("<style jsx>", text.indexOf("export default"));
  const end = text.indexOf("</style>", start) + "</style>".length;
  assert.ok(start >= 0 && end > start, "fixture has its scoped style");
  const originalTag = text.slice(start, end);
  const changedTag = originalTag.replace("180, 40, 20", "181, 40, 20");
  assert.notEqual(changedTag, originalTag);
  writeFileSync(component, text.slice(0, start) + changedTag + text.slice(end) + `\n/* ${originalTag} */\n`);
  run(target, "npm", ["run", "build"]);
  const edited = resolve(work, "edited.json");
  const control = JSON.parse(readFileSync(expected, "utf8"));
  for (const [phase, row] of Object.entries(control)) {
    if (phase === "server HTML without hydration") continue;
    assert.equal(row.amber.color, "rgb(180, 40, 20)", phase);
    row.amber.color = "rgb(181, 40, 20)";
  }
  writeFileSync(edited, JSON.stringify(control));
  await withBuiltServer(target, { framework: "start" }, async base => {
    run(target, process.execPath, ["check/browser.cjs"], false, { BASE_URL: base, COMPARE_WITH: edited });
  });
  console.log("An edited scoped tag compiles; its old copy in a comment does not.");
  console.log("Scoped client styles match the measured source in all browser phases.");
} finally {
  rmSync(work, { recursive: true, force: true });
}
