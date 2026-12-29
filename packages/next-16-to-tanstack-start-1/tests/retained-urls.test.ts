import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtureApp, runFixture } from "./harness.ts";

for (const prefix of ["/_next/", "/assets/"]) {
  test(`asset review scans surviving ${prefix} references after an unrelated edit`, async () => {
    const path = "src/asset.test.ts";
    const run = await runFixture(fixtureApp({
      "next.config.ts": "export default { trailingSlash: true };",
      [path]: `import config from '../next.config';\nexport const slash = config.trailingSlash;\nexport const script = '${prefix}static/chunks/sample.js';\nexport const image = '${prefix}image';`,
      "app/page.tsx": `import Link from 'next/link';\nexport default function Home(){ return <Link href='/'>Home</Link> }`,
    }));
    assert.equal(run.status, "succeeded", run.error ?? undefined);
    const output = run.changes[path];
    assert.ok(output && /app\.config/.test(output), "the same file must actually move to app.config");
    const flags = (run.output as { flagged: { file: string; line?: number; why: string }[] }).flagged;
    const warnings = flags.filter(f => f.why.startsWith("still refers to /_next/"));
    const sites = output.split("\n").flatMap((line, index) => line.includes("/_next/") ? [`${path}:${index + 1}`] : []);
    assert.equal(sites.length, prefix === "/_next/" ? 2 : 0);
    assert.deepEqual(warnings.map(f => `${f.file}:${f.line}`), sites);
  });
}
