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

test("the request alias is a filesystem path even without a dot prefix", async () => {
  const { PLUGIN_MODULE, REQUEST_PATH_ALIAS } = await import("../src/plugin.ts");
  const request = "locale/witness.ts";
  const script = `import make from ${JSON.stringify(PLUGIN_MODULE)};
    const output = make(${JSON.stringify(request)})({});
    const aliases = output.turbopack?.resolveAlias ?? output.experimental?.turbo?.resolveAlias;
    console.log(JSON.stringify(aliases));`;
  const aliases = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: installed, encoding: "utf8", env: { ...process.env, TURBOPACK: "1", NODE_ENV: "production" },
  }));
  assert.equal(aliases[REQUEST_PATH_ALIAS], request);
});

test("the verified 4.14.9 plugin does not change the compiler or experimental Lightning CSS selection", () => {
  assert.equal(JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).version, "4.14.9");
  const check = `
    const assert = requireForTest("node:assert/strict");
    for (const turbo of [false, true]) {
      if (turbo) process.env.TURBOPACK = '1'; else delete process.env.TURBOPACK;
      const wrap = make('./i18n/request.ts');
      for (const legacy of [false, true]) for (const enabled of [undefined, false, true]) {
        const compiler = Object.freeze({ styledJsx: false });
        const experimental = Object.freeze({ ...(legacy ? { turbo: {} } : {}), ...(enabled === undefined ? {} : { useLightningcss: enabled }) });
        for (const input of [{}, { experimental }, { compiler, experimental }]) {
          const result = wrap(Object.freeze(input));
          assert.equal(result.compiler, input.compiler);
          assert.equal(result.experimental?.useLightningcss, input.experimental?.useLightningcss);
        }
      }
    }`;
  for (const args of [["--input-type=commonjs"], ["--input-type=module"], ["--input-type=module", "--conditions=development"]]) {
    const load = args[0]!.includes("commonjs") ? `const requireForTest = require; const make = require('next-intl/plugin');`
      : `import {createRequire} from 'node:module'; const requireForTest = createRequire(import.meta.url); import make from 'next-intl/plugin';`;
    execFileSync(process.execPath, [...args, "-e", load + check], { cwd: installed, stdio: "pipe" });
  }
});
