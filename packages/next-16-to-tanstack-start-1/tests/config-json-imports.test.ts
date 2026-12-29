import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { migrate } from "./harness.ts";

test("emitted ESM config carries native Node JSON import attributes", async () => {
  const file = '{"value":"yes"}';
  const output = await migrate({
    "next.config.mjs": `import data from "./config-data.json";
import explicit from "./config-data.json" with { type: "json" };
const dynamic = import("./config-data.json");
export default { env: { JSON_STATIC: data.value + explicit.value } };
export { dynamic };`,
    "config-data.json": file,
  });
  const config = String(output["app.config.ts"]);
  assert.equal((config.match(/with \{ type: "json" \}/g) ?? []).length, 2);
  assert.match(config, /import\("\.\/config-data\.json", \{ with: \{ type: "json" \} \}\)/);
  const dir = mkdtempSync(join(tmpdir(), "next-config-json-"));
  try {
    writeFileSync(join(dir, "config-data.json"), file);
    writeFileSync(join(dir, "app.config.mjs"), config);
    const runtime = await import(pathToFileURL(join(dir, "app.config.mjs")).href);
    assert.equal(runtime.default.env.JSON_STATIC, "yesyes");
    assert.equal((await runtime.dynamic).default.value, "yes");
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});
