import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const left = "@codemod-models/left";
const right = "@codemod-models/right";
const shared = "@codemod-models/leaf";

function stageFixture(mode: "single" | "shared" | "conflict", fn: (example: { output: string; stage: () => ReturnType<typeof runStager> }) => void) {
  const temp = mkdtempSync(join(tmpdir(), "staging-"));
  const repo = join(temp, "repository");
  const pkg = join(repo, "packages", "workflow");
  const output = join(temp, "bundle");
  const put = (path: string, text: string) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  };
  const dependency = (base: string, name: string, version: string, value: string, dependencies: Record<string, string> = {}) => {
    const path = join(base, "node_modules", name);
    put(join(path, "package.json"), JSON.stringify({ name, version, exports: { ".": "./entry.cjs" }, dependencies }));
    put(join(path, "entry.cjs"), `module.exports = ${value};`);
    return path;
  };
  try {
    put(join(pkg, "package.json"), JSON.stringify({
      files: ["workflow.ts"],
      type: "module",
      dependencies: mode === "single" ? { [left]: "1.0.0" } : { [left]: "1.0.0", [right]: "1.0.0" },
    }));
    put(join(pkg, "workflow.ts"), `import entry from "${left}"; export default entry;`);
    put(join(pkg, "registry/codemod.yaml"), 'name: "witness"\nversion: "1.0.0"\n');
    put(join(pkg, "registry/README.md"), "Synthetic staging input.");
    const script = join(pkg, "tests/tools/stage-registry.mjs");
    mkdirSync(dirname(script), { recursive: true });
    cpSync(fileURLToPath(new URL("./tools/stage-registry.mjs", import.meta.url)), script);

    // The root leaf can be resolved, and satisfies the same broad range as the local one.
    // Only importer-relative resolution sees the actual leaf used by the first parent.
    const rootLeaf = dependency(repo, shared, "2.0.0", '"root leaf"');
    const first = dependency(repo, left, "1.0.0", `require("${shared}")`, { [shared]: "*" });
    const localLeaf = mode === "shared" ? rootLeaf : dependency(first, shared, "1.0.0", '"local leaf"');
    const requireFirst = createRequire(join(first, "entry.cjs"));
    assert.equal(requireFirst.resolve(shared), join(localLeaf, "entry.cjs"), "Node resolution source control");
    assert.equal(requireFirst(shared), mode === "shared" ? "root leaf" : "local leaf");
    if (mode !== "single") {
      const second = dependency(repo, right, "1.0.0", `require("${shared}")`, { [shared]: "*" });
      const requireSecond = createRequire(join(second, "entry.cjs"));
      assert.equal(requireSecond.resolve(shared), join(rootLeaf, "entry.cjs"), "the second declaration selects its own effective leaf");
      assert.equal(requireSecond(shared), "root leaf");
    }
    fn({ output, stage: () => runStager(repo, script, output) });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

// This invokes only the local staging script. No CLI, auth, or network calls.
function runStager(cwd: string, script: string, output: string) {
  const run = spawnSync(process.execPath, [script, output], { cwd, encoding: "utf8", timeout: 30_000 });
  assert.ifError(run.error);
  return { status: run.status, log: run.stdout + run.stderr };
}

test("registry staging follows the importer's nested dependency over a resolvable root copy", () => {
  stageFixture("single", ({ output, stage }) => {
    const result = stage();
    assert.equal(result.status, 0, result.log);
    const requireStaged = createRequire(join(output, "workflow.ts"));
    assert.equal(requireStaged(left), "local leaf", "the staged graph must select the same leaf as Node selects at source");
  });
});

test("registry staging rejects a package resolved at two actual versions even when the ranges agree", () => {
  stageFixture("conflict", ({ stage }) => {
    const result = stage();
    assert.notEqual(result.status, 0, "flattening the two selected leaf versions silently changes one importer");
    assert.ok(result.log.includes(shared), result.log);
    assert.match(result.log, /\b1\.0\.0\b/);
    assert.match(result.log, /\b2\.0\.0\b/);
  });
});

test("registry staging accepts repeated declarations that resolve to the same package", () => {
  stageFixture("shared", ({ output, stage }) => {
    const result = stage();
    assert.equal(result.status, 0, result.log);
    const requireStaged = createRequire(join(output, "workflow.ts"));
    assert.equal(requireStaged(left), "root leaf");
    assert.equal(requireStaged(right), "root leaf");
  });
});
