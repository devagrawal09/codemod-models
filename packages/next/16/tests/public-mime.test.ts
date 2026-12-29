import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { NEXT_PUBLIC_MIME_PROBE } from "../src/public-mime.ts";

const invoke = (cwd: string, depth = "0") => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", NEXT_PUBLIC_MIME_PROBE, "--", depth], { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};

test("the MIME probe cannot infer the backend from a version or execute installed modules", t => {
  const root = mkdtempSync(join(tmpdir(), "next-public-mime-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const next = join(root, "node_modules/next");
  mkdirSync(join(next, "dist/server"), { recursive: true });
  mkdirSync(join(next, "dist/compiled/send"), { recursive: true });
  writeFileSync(join(next, "package.json"), JSON.stringify({ name: "next", version: "16.4.6" }));
  const sideEffect = "require('node:fs').writeFileSync('executed', 'wrong'); throw Error('must not run');";
  writeFileSync(join(next, "dist/server/serve-static.js"), sideEffect);
  writeFileSync(join(next, "dist/compiled/send/index.js"), sideEffect);
  assert.equal(invoke(root), "");
  assert.equal(invoke(root, "-1"), "");
  assert.equal(invoke(root, "65"), "");
  assert.ok(!existsSync(join(root, "executed")));
  const leaf = join(root, "apps/site");
  mkdirSync(leaf, { recursive: true });
  assert.equal(invoke(leaf), "", "an install outside the selected root is unverified");
});
