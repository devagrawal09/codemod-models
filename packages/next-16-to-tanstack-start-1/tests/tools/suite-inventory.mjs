// Discover registration separately from execution: a new case in a filtered
// file must not vanish because it is missing from the scheduling manifest.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { excluded, fontKeys, inventory, optKeys, pkg, tools } from "./suite-plan.mjs";

const self = fileURLToPath(import.meta.url);
const entries = [
  ...readdirSync(join(pkg, "tests")).filter((name) => name.endsWith(".test.ts") && name !== excluded).sort(),
  "tools/cookie-transport-parity.mjs",
];
const allKeys = [...optKeys, "font-browser"];
const registrationRoot = pathToFileURL(join(pkg, "tests/")).href;
const identity = ({ file, name }) => `${file}\t${name}`;
const rootSkip = "keeps the default boundaries when the lockfile is unreadable";

async function discover(profile) {
  for (const key of [...optKeys, ...fontKeys, "FONT_PREFIX_POSTSCRIPT"]) delete process.env[key];
  for (const key of profile === "all" ? allKeys : profile ? [profile] : []) {
    assert.ok(allKeys.includes(key), `bad inventory profile: ${key}`);
    if (key === "font-browser") for (const fontKey of fontKeys) process.env[fontKey] = "inventory-only";
    else process.env[key] = "1";
  }
  const records = [];
  let file;
  const key = Symbol.for("suite.inventoried-test");
  function record(name, options, forced = false) {
    assert.equal(typeof name, "string", "suite requires named tests");
    assert.ok(!options?.only, `only: ${name}`);
    records.push({ file, name, skip: Boolean(options?.skip || forced) });
  }
  const collect = (name, options) => record(name, options);
  collect.skip = (name, options) => record(name, options, true);
  collect.todo = (name, options) => record(name, options, true);
  collect.only = (name) => { throw new Error(`only: ${name}`); };
  globalThis[key] = collect;
  const mock = `export const test = globalThis[Symbol.for("suite.inventoried-test")]; export default test;
    export const it = test; export const describe = (name, fn) => fn();
    export const before = () => {}; export const after = before;
    export const beforeEach = before; export const afterEach = before;`;
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "node:test" && context.parentURL?.startsWith(registrationRoot)) {
        return { url: `data:text/javascript,${encodeURIComponent(mock)}`, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
  try {
    for (file of entries) await import(pathToFileURL(join(pkg, "tests", file)).href);
  } finally {
    hook.deregister();
    delete globalThis[key];
  }
  return records;
}

const knownSkip = ({ file, name }) => file === "boundary-packages.test.ts" && name === rootSkip && process.getuid?.() === 0;
const manifest = join(tools, "suite-cases.tsv");
if (process.argv[2] === "--discover") {
  console.log(JSON.stringify(await discover(process.argv[3])));
} else if (process.argv[2] === "--write") {
  const lookup = (profile) => JSON.parse(execFileSync(process.execPath, [self, "--discover", profile],
    { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }));
  const ordinary = lookup("");
  const profiles = new Map(allKeys.map((key) => [key, lookup(key)]));
  const identities = ordinary.map(identity);
  for (const [key, rows] of profiles) {
    assert.deepEqual(rows.map(identity), identities, `test registration itself depends on ${key}; use explicit skip options`);
  }
  const times = new Map();
  if (process.argv[3] || readdirSync(tools).includes("suite-cases.tsv")) {
    const old = process.argv[3];
    const rows = old ? readFileSync(old, "utf8").trimEnd().split("\n").slice(1).map((line) => {
      const [file, opt, s, name] = line.split("\t");
      return { file, opt, name, sec: Number(s) };
    }) : inventory();
    for (const row of rows) {
      const id = identity(row);
      if (!times.has(id)) times.set(id, []);
      times.get(id).push(row.sec);
    }
  }
  const lines = ordinary.map((row, index) => {
    let opt = "";
    if (row.skip && !knownSkip(row)) {
      const matching = allKeys.filter((key) => !profiles.get(key)[index].skip);
      assert.equal(matching.length, 1, `can't classify opt-in for ${identity(row)}`);
      [opt] = matching;
    }
    assert.ok(!/[\t\r\n]/.test(row.name), `TSV cannot encode test name: ${row.name}`);
    const sec = times.get(identity(row))?.shift() ?? (opt ? 35 : 2);
    return [row.file, opt, sec, row.name].join("\t");
  });
  writeFileSync(manifest, "# entrypoint\topt-in env (or font-browser)\tbaseline seconds\ttest name\n" + lines.join("\n") + "\n");
  console.log(`wrote ${lines.length} test registrations`);
} else {
  assert.equal(process.argv.length, 2, "usage: suite-inventory.mjs [--write [prior timings TSV]]");
  const rows = inventory();
  const actual = await discover("all");
  assert.deepEqual(actual.map(identity).sort(), rows.map(identity).sort(), "registered tests differ from suite-cases.tsv");
  assert.deepEqual(actual.filter((row) => row.skip && !knownSkip(row)).map(identity), [], "tests still skip with all opt-ins configured");
  console.log(`${rows.length} named top-level test registrations accounted for`);
}
