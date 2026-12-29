// Synthetic negative controls. Run from a clean checkout with the same CLI and
// installed models as compare-workflow-output.mjs. Creates only unreachable
// Git objects and a temporary index; it never changes the checkout or refs.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = fileURLToPath(new URL("../../", import.meta.url));
const tool = fileURLToPath(new URL("./compare-workflow-output.mjs", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "compare-control-"));
const env = { ...process.env, GIT_INDEX_FILE: join(scratch, "index") };
const git = (args, input) => execFileSync("git", ["-c", "gc.auto=0", "-c", "maintenance.auto=false", ...args],
  { cwd: pkg, env, input, encoding: "utf8" }).trim();
const prefix = git(["rev-parse", "--show-prefix"]);
const shared = `${prefix}migration/shared.ts`;
const base = git(["rev-parse", "HEAD"]);

function run(revision, expected, pattern) {
  const result = spawnSync(process.execPath, [tool, revision], { cwd: pkg, env, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  assert.equal(result.status, expected, `unexpected exit: ${result.error ?? result.stderr}`);
  assert.match(result.stdout + result.stderr, pattern);
  console.log(`PASS: ${revision === base ? "self comparison" : pattern}`);
}

try {
  run(base, 0, /PASS: 9 byte-identical/);
  const source = git(["show", `${base}:${shared}`]);
  const original = "export const STAND_INS_DIR = `${START_SRC}/start`;";
  assert.ok(source.includes(original), "synthetic mutation anchor changed");
  const blob = git(["hash-object", "-w", "--stdin"], source.replace(original,
    "export const STAND_INS_DIR = `${START_SRC}/synthetic-control`;"));
  git(["read-tree", base]);
  git(["update-index", "--cacheinfo", "100644", blob, shared]);
  const changed = git(["commit-tree", git(["write-tree"]), "-p", base, "-m", "Synthetic workflow mutation"]);
  run(changed, 1, /(?:files|changes|output|steps) changed at byte/);
  git(["read-tree", base]);
  git(["update-index", "--force-remove", "--", "migration/shared.ts"]);
  const missing = git(["commit-tree", git(["write-tree"]), "-p", base, "-m", "Synthetic missing workflow dependency"]);
  run(missing, 1, /cannot resolve '\.\/migration\/shared\.ts'/);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
