import assert from "node:assert/strict";
import { test } from "node:test";
import { LAYOUT, PAGE, fixtureApp, manifest, runFixture } from "./harness.ts";

const configFile = "next.config.mjs";
const extensions = ["entry.tsx", "entry.ts"];
const activeProxy = "proxy.entry.ts";
const inactiveProxy = "proxy.ts";
const activeInstrumentation = "instrumentation.entry.ts";
const inactiveInstrumentation = "instrumentation.ts";
const pageMarker = "FIXTURE_CONVENTION_PAGE";

const fixtures = (config: string) => ({
  "package.json": manifest(),
  "app/layout.entry.tsx": LAYOUT,
  "app/page.entry.tsx": PAGE.replace("Home</h1>", `${pageMarker}</h1>`),
  [activeProxy]: `export default function proxy() { return new Response("active proxy"); }`,
  [inactiveProxy]: `export function proxy() { return new Response("inactive proxy"); }`,
  [activeInstrumentation]: `export function register() { console.log("active registration"); }`,
  [inactiveInstrumentation]: `export function register() { console.log("inactive registration"); }`,
  [configFile]: config,
});

type Run = Awaited<ReturnType<typeof runFixture>>;
type Result = {
  flagged?: { file: string; line?: number; why: string }[];
  report?: { issues: { locations: { file: string }[] }[] };
};

function assertSelected(run: Run) {
  assert.equal(run.status, "succeeded", run.error ?? undefined);
  const runtime = Object.entries(run.changes)
    .filter(([path]) => /\.(?:[cm]?ts|tsx)$/.test(path))
    .map(([, text]) => text).join("\n");
  const specifiers = Array.from(runtime.matchAll(/["']((?:\.\.\/)+[^"'\n]+)["']/g), match => match[1]);
  assert.ok(runtime.includes(pageMarker) || runtime.includes("page.entry"), "custom-extension page wired");
  for (const name of ["proxy", "instrumentation"]) {
    assert.ok(specifiers.some(path => path?.match(new RegExp(`/${name}\\.entry(?:\\.ts)?$`))), `${name}.entry is wired`);
    assert.ok(!specifiers.some(path => path?.match(new RegExp(`^(?:\\.\\./)+${name}(?:\\.ts)?$`))), `${name}.ts is not wired`);
  }
  const flags = (run.output as Result).flagged ?? [];
  assert.ok(!flags.some(({ why }) => /pageExtensions.+(?:unknown|unproved|assum|couldn't|cannot)/i.test(why)), JSON.stringify(flags));
}

test("conventions: a plain array selects the exact proxy and instrumentation", async () => {
  assertSelected(await runFixture(fixtures(`export default { pageExtensions: ${JSON.stringify(extensions)} };`)));
});

test("conventions: a computed pageExtensions array still needs a literal even for a pure spread", async () => {
  const source = `const page = ["entry.tsx"];
    export default { pageExtensions: [...page, "entry.ts"] };`;
  const { default: config } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
  assert.deepEqual(config.pageExtensions, extensions, "JavaScript source control");
  // Safe miss: a data-kind proof is not a value proof. Keep the JS oracle above.
  const run = await runFixture(fixtures(source));
  assert.equal(run.status, "failed");
  assert.match(run.error ?? "", /pageExtensions/);
  assert.deepEqual(run.changes, {});
});

test("conventions: a scattered literal list must not hide mutation before the export", async () => {
  const source = `const page = ["entry.tsx"];
    page.push("ts");
    export default { pageExtensions: [...page, "entry.ts"] };`;
  const { default: config } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
  assert.deepEqual(config.pageExtensions, ["entry.tsx", "ts", "entry.ts"], "mutation affects convention discovery");
  const run = await runFixture(fixtures(source));
  assert.equal(run.status, "failed", "mutated list leaves conflicting on-disk candidates");
  assert.deepEqual(run.changes, {});
});

for (const proved of [true, false]) {
  test(`conventions: unrelated string-list data with ${proved ? "pure trim" : "a mutating map callback"}`, async () => {
    const callback = proved
      ? "(part) => part.trim()"
      : "(part) => { process.env.FIXTURE_UNPROVED_CALLBACK = part; return part.trim(); }";
    const source = `
      const labels = " pebble, , clay ".split(",").map(${callback}).filter(Boolean).join("|");
      export default { pageExtensions: ["entry.tsx", "entry.ts"], env: { FIXTURE_LABELS: labels } };`;
    if (proved) {
      const { default: config } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
      assert.equal(config.env.FIXTURE_LABELS, "pebble|clay");
      assert.deepEqual(config.pageExtensions, extensions);
    }
    const run = await runFixture(fixtures(source));
    if (proved) assertSelected(run);
    else {
      assert.equal(run.status, "failed", "unsupported callback must not prove ownership");
      assert.deepEqual(run.changes, {});
    }
  });
}

test("conventions: a lexically shadowed Boolean is not the pure array predicate", async () => {
  const source = `const Boolean = (value) => {
    process.env.FIXTURE_FILTER_EFFECT = value;
    return value.length > 0;
  };
  const labels = " pebble, , clay ".split(",").map(part => part.trim()).filter(Boolean).join("|");
  export default { pageExtensions: ["entry.tsx", "entry.ts"], env: { FIXTURE_LABELS: labels } };`;
  const run = await runFixture(fixtures(source));
  assert.equal(run.status, "failed");
  assert.deepEqual(run.changes, {});
});

for (const kind of ["request boundary", "instrumentation"] as const) {
  test(`conventions: unproved ${kind} names both candidates and their config, without writes`, async () => {
    const files = { ...fixtureApp({
      [configFile]: `export default { pageExtensions: process.env.SYNTHETIC_ENDINGS?.split(",") ?? ["tsx", "ts"] };`,
    }) };
    const candidates = kind === "request boundary" ? [activeProxy, inactiveProxy] : [activeInstrumentation, inactiveInstrumentation];
    for (const path of candidates) {
      files[path] = kind === "request boundary" ? `export function proxy() { return new Response("fixture"); }` : "export function register() {}";
    }
    const run = await runFixture(files);
    assert.equal(run.status, "failed", "do not choose a candidate speculatively");
    assert.deepEqual(run.changes, {});
    const report = (run.output as Result | undefined)?.report;
    assert.match(run.error ?? "", /pageExtensions/);
    const containsOwners = (diagnostic: string) => [configFile, ...candidates].every(path => diagnostic.includes(path));
    assert.ok(containsOwners(run.error ?? "") || report?.issues.some(issue => containsOwners(JSON.stringify(issue))),
      `no single actionable diagnostic names ${[configFile, ...candidates].join(", ")}: ${run.error}`);
  });
}
