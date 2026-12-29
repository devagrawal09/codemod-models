import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

// Exercise staging alone, with a nested dependency and a different version at the root.
for (const conflict of [false, true]) test(`stage models from their declaring package (conflict: ${conflict})`, (t) => {
  const scratch = mkdtempSync(join(tmpdir(), "stage-models-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const root = join(scratch, "repo");
  const out = join(scratch, "out");
  const write = (file: string, text: string) => {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  };
  const pkg = "packages/example";
  write(`${pkg}/registry/codemod.yaml`, 'name: "example"\nversion: "1.0.0"\n');
  write(`${pkg}/registry/README.md`, "example");
  write(`${pkg}/package.json`, JSON.stringify({ files: [], dependencies: { "@codemod-models/a": "*", "@codemod-models/b": "*" } }));
  const tool = `${pkg}/tests/tools/stage-registry.mjs`;
  write(tool, "");
  copyFileSync(new URL("./tools/stage-registry.mjs", import.meta.url), join(root, tool));
  write("node_modules/@codemod-models/a/package.json", '{"dependencies":{"kit":"2"}}');
  write("node_modules/@codemod-models/b/package.json", conflict ? '{"dependencies":{"kit":"1"}}' : "{}");
  write("node_modules/@codemod-models/a/node_modules/kit/package.json", '{"name":"kit","version":"2.0.0"}');
  write("node_modules/kit/package.json", '{"name":"kit","version":"1.0.0"}');
  const run = spawnSync(process.execPath, [join(root, tool), out], { encoding: "utf8" });
  if (conflict) {
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /conflict.*kit/i);
  } else {
    assert.equal(run.status, 0, run.stderr);
    assert.equal(JSON.parse(readFileSync(join(out, "node_modules/kit/package.json"), "utf8")).version, "2.0.0");
  }
});
