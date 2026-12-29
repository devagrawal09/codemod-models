import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { fixtureApp, runFixture } from "./harness.ts";

const require = createRequire(import.meta.url);
const nextConfigModule = pathToFileURL(require.resolve("next/dist/server/config.js")).href;

// A config whose values are literal choices on a simple environment check (the shape
// real apps use for deploy-time flags). Both the stock Next config loader and the
// emitted app.config must evaluate the same env map under each environment.
const source = `const enabled = process.env.FLAG === "1"
export default {
  env: { FLAG: enabled ? "true" : "false" },
};
`;

test("env-conditioned literal config values migrate and evaluate the same on stock Next and emitted app.config", async () => {
  const dir = mkdtempSync(join(tmpdir(), "env-config-proof-"));
  const original = process.env.FLAG;
  try {
    writeFileSync(join(dir, "next.config.mjs"), source);
    for (const flag of ["1", undefined]) {
      if (flag === undefined) delete process.env.FLAG;
      else process.env.FLAG = flag;
      const emitted = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "--eval",
        `import next from ${JSON.stringify(nextConfigModule)};
         const { env } = await next.default("phase-production-build", process.cwd());
         process.stdout.write(JSON.stringify(env));`,
      ], {
        cwd: dir,
        env: flag === undefined ? Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== "FLAG")) : process.env,
        encoding: "utf8",
      })) as { FLAG: string };

      const migrated = await runFixture(fixtureApp({ "next.config.mjs": source }));
      assert.equal(migrated.status, "succeeded", migrated.steps.find(step => step.error)?.error);
      const appConfig = migrated.changes["app.config.ts"];
      assert.ok(appConfig, "emitted app.config.ts");
      writeFileSync(join(dir, "app.config.mjs"), appConfig);
      const runtime = await import(`${pathToFileURL(join(dir, "app.config.mjs")).href}?flag=${flag ?? "unset"}`);
      assert.equal(runtime.default.env.FLAG, emitted.FLAG, `FLAG=${flag ?? "unset"}`);
      assert.equal(runtime.default.env.FLAG, flag === "1" ? "true" : "false");
    }
  } finally {
    if (original === undefined) delete process.env.FLAG;
    else process.env.FLAG = original;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("env-selected pageExtensions and unproved conditions keep their refusal with no writes", async () => {
  const proxy = `export function proxy() { return new Response("active", { status: 403 }); }`;
  for (const [bad, why] of [
    [`const enabled = process.env.FLAG === "1"; export default { pageExtensions: enabled ? ["page.ts"] : ["tsx"] };`, /cannot determine pageExtensions statically/],
    [`const enabled = sideEffect(); export default { env: { FLAG: enabled ? "true" : "false" } };`, /cannot prove pageExtensions/],
    [`let enabled = process.env.FLAG === "1"; enabled = true; export default { env: { FLAG: enabled ? "true" : "false" } };`, /cannot prove pageExtensions/],
  ] as const) {
    const refused = await runFixture(fixtureApp({
      "next.config.mjs": bad,
      "proxy.ts": proxy,
      "proxy.test.ts": proxy,
    }));
    assert.notEqual(refused.status, "succeeded", bad);
    assert.match(refused.steps.find(step => step.error)?.error ?? refused.error ?? "", why, bad);
    assert.deepEqual(Object.keys(refused.changes), [], bad);
  }
});
