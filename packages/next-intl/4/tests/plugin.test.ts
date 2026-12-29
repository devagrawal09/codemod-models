import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix } from "node:path";
import { execFileSync } from "node:child_process";
import { PLUGIN_FILES } from "../src/fingerprint.ts";

const require = createRequire(import.meta.url);
const installed = join(dirname(require.resolve("next-intl/plugin")), "../../..");

test("fingerprints match the npm plugin entries and internal ESM import closure", () => {
  const seen = new Set<string>();
  function visit(path: string) {
    if (seen.has(path)) return;
    seen.add(path);
    const text = readFileSync(join(installed, path), "utf8");
    for (const match of text.matchAll(/(?:from\s*|import\s*)["'](\.[^"']+)["']/g))
      visit(posix.normalize(posix.join(posix.dirname(path), match[1]!)));
  }
  visit("dist/esm/development/plugin.js");
  visit("dist/esm/production/plugin.js");
  seen.add("dist/cjs/development/plugin.cjs");
  assert.deepEqual([...seen].sort(), Object.keys(PLUGIN_FILES).sort());
  for (const path of seen) {
    const hash = createHash("sha256").update(readFileSync(join(installed, path))).digest("hex");
    assert.equal(hash, PLUGIN_FILES[path], path);
  }
});

test("stock require and both import conditions preserve absent and literal extensions", () => {
  const check = `const wrap = make('./i18n/request.ts');
for (const e of [undefined, ['page.tsx', 'ts'], ['tsx','ts','jsx','js']]) {
  const input = e ? {pageExtensions: e} : {};
  const output = wrap(input);
  if (output.pageExtensions !== e) throw Error('extensions changed');
}`;
  for (const [args, script] of [
    [["--input-type=commonjs"], `const make = require('next-intl/plugin');\n${check}`],
    [["--input-type=module"], `import make from 'next-intl/plugin';\n${check}`],
    [["--input-type=module", "--conditions=development"], `import make from 'next-intl/plugin';\n${check}`],
  ] as const) {
    execFileSync(process.execPath, [...args, "-e", script], { cwd: installed, stdio: "pipe" });
  }
});
