import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { FUMADOCS_VITE_ENTRY } from "../migration/content-entry.ts";

test("the Fumadocs entry probe recognizes the published 15.0.12 sync default ABI without running it", () => {
  const root = mkdtempSync(join(tmpdir(), "fumadocs-legacy-entry-"));
  try {
    const app = join(root, "apps", "docs");
    const pkg = join(root, "node_modules", "fumadocs-mdx");
    mkdirSync(app, { recursive: true });
    mkdirSync(pkg, { recursive: true });
    writeFileSync(join(pkg, "package.json"), JSON.stringify({
      name: "fumadocs-mdx", version: "15.0.12", type: "module", exports: { "./vite": "./vite.js" },
    }));
    const entry = join(pkg, "vite.js");
    const run = () => {
      const result = spawnSync(process.execPath, ["--input-type=module", "-e", FUMADOCS_VITE_ENTRY], { cwd: app, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout.trim();
    };
    writeFileSync(entry, 'throw Error("the probe must not execute the package");\nfunction mdx(forcedConfig, pluginOptions = {}) {}\nfunction postInstall() {}\nexport { mdx as default, postInstall };\n');
    assert.equal(run(), "legacy-default");
    writeFileSync(entry, 'function mdx(other, pluginOptions = {}) {}\nexport { mdx as default };\n');
    assert.equal(run(), "unverified");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
