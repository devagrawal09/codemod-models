// What a next.config's own values become: aliases, spreads, the modules that import it, and Vitest beside it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { LAYOUT, manifest, migrate, MIGRATION_ONLY, outputOf, PAGE, runFixture } from "./harness.ts";

const flagsOf = async (files: Record<string, string>) =>
  (await outputOf(files)).flagged.filter(({ file }) => /next\.config|\.test\.ts|check\.ts/.test(file));

test("the app's own turbopack.resolveAlias reaches app.config, without the rest of turbopack", async () => {
  const config = `const NAME = process.env.NEXT_PUBLIC_NAME ?? "plain";
export default {
  turbopack: { root: "..", resolveAlias: { "@catalog": \`./catalogs/\${NAME}.json\` } },
};
`;
  const out = await migrate({ "next.config.mjs": config });
  assert.match(out["app.config.ts"]!, /turbopack: \{ resolveAlias: \{ "@catalog": `\.\/catalogs\/\$\{NAME\}\.json` \} \}/);
  assert.doesNotMatch(out["app.config.ts"]!, /root:/);
  assert.deepEqual((await flagsOf({ "next.config.mjs": config })).filter(({ why }) => /resolveAlias/.test(why)), []);
});

test("aliases vite.config can't express are flagged by line", async () => {
  const flags = await flagsOf({ "next.config.mjs": `export default {
  turbopack: {
    resolveAlias: {
      "icons/*": "./icons/*",
      "@shared": { browser: "./a.ts", default: "./b.ts" },
      ...more(),
      list: ["./missing.ts", "./a.ts"],
      only: { default: ["./a.ts"] },
      fs: { browser: "./stub.ts" },
      "server-only": "./fake-marker.ts",
    },
  },
};
function more() { return {}; }
` });
  const found = flags.filter(({ why }) => /^turbopack\.resolveAlias: /.test(why)).map(({ line, why }) => [line, why.slice(25, 60)]);
  assert.deepEqual(found.map(([line]) => line), [4, 5, 6, 7, 8, 9, 10], JSON.stringify(flags));
  assert.match(flags.find(({ line }) => line === 10)!.why, /environment guards still win/);
  const computed = await flagsOf({ "next.config.mjs": `const turbopack = { resolveAlias: { a: "./a.ts" } };\nexport default { turbopack };\n` });
  assert.ok(computed.some(({ line, why }) => line === 2 && /options are computed/.test(why)), JSON.stringify(computed));
});

test("a spread inside an option app.config evaluates isn't flagged; other spreads still are", async () => {
  const kept = `const RULES = [{ key: "a", value: "b" }];
export default {
  allowedDevOrigins: ["x.test", ...(process.env.MORE ? process.env.MORE.split(",") : [])],
  async headers() { return [{ source: "/", headers: [...RULES] }]; },
};
`;
  assert.deepEqual((await flagsOf({ "next.config.mjs": kept })).filter(({ why }) => /not evaluated/.test(why)), []);
  assert.match((await migrate({ "next.config.mjs": kept }))["app.config.ts"]!, /headers: \[\.\.\.RULES\]/);
  for (const config of [
    `const more = load();\nexport default { ...more };\nfunction load() { return {}; }\n`,
    `const more = ["a"];\nexport default { transpilePackages: [...more] };\n`,
    `const more = { a: 1 };\nexport default { experimental: { ...more } };\n`,
  ]) assert.ok((await flagsOf({ "next.config.mjs": config })).some(({ why }) => /not evaluated/.test(why)), config);
});

test("a module that imports next.config follows it to app.config", async () => {
  const files = {
    "next.config.ts": `import type { NextConfig } from "next";\nconst config: NextConfig = { output: "standalone", async headers() { return []; } };\nexport default config;\n`,
    "lib/config.test.ts": `import nextConfig from "../next.config";\nimport again from "../next.config.ts";\nconst later = () => import("../next.config");\nexport const read = [nextConfig.headers, nextConfig.output, again, later];\n`,
    "lib/other.ts": `import x from "./next.config";\nexport { x };\n`,
    "lib/next.config.ts": `export default 1;\n`,
  };
  const out = await migrate(files);
  assert.equal(out["lib/config.test.ts"]!.match(/"\.\.\/app\.config"/g)?.length, 3);
  assert.equal(out["lib/other.ts"], undefined);
  const flags = await flagsOf(files);
  assert.deepEqual(flags.filter(({ file }) => file === "lib/config.test.ts").map(({ line, why }) => [line, why.split(":")[0]]), [
    [4, "nextConfig.output reads next.config, which is now app.config.ts"],
    // The whole config handed on: what's read from it is unknown.
    [4, "next.config is now app.config.ts, which keeps only the options the migrated app uses. Check what's read from again here"],
    [3, "this loads next.config, which is now app.config.ts"],
  ]);
});

test("reads of next.config through brackets, destructuring and a tsconfig path are flagged when app.config can't answer", async () => {
  const flags = await flagsOf({
    "next.config.ts": `export default { output: "standalone", turbopack: { resolveAlias: { a: "./a.ts" } }, async headers() { return []; } };\n`,
    "lib/a.test.ts": `import cfg from "../next.config";
const { headers, output, ...rest } = cfg;
export const all = [headers, output, rest, cfg["output"], cfg["headers"], cfg.turbopack.resolveAlias, cfg.turbopack];
Object.keys(cfg);
export function unrelated(cfg: { output: string }) { return cfg.output; }
`,
    "lib/b.test.ts": `import cfg from "@/next.config";\nexport { cfg };\n`,
  });
  assert.deepEqual(flags.filter(({ file }) => file === "lib/a.test.ts").map(({ line, why }) => [line, why.split(" ")[0]]).sort(),
    [[2, "cfg.output"], [2, "next.config"], [3, "cfg.output"], [3, "cfg.turbopack"], [4, "next.config"]]);
  assert.ok(flags.some(({ file, why }) => file === "lib/b.test.ts" && /may name next\.config/.test(why)));
});

test("the root layout follows the moved config; unresolved CommonJS or competing targets aren't repointed", async () => {
  const files = {
    "next.config.ts": `export default { async headers() { return []; } };\n`,
    "app/layout.tsx": `import cfg from "../next.config.ts";\n${LAYOUT.replace("{children}", "{String(Boolean(cfg.headers))}{children}")}`,
    "lib/load.cjs": `module.exports = require("../next.config.ts");\n`,
    "lib/near.test.ts": `import cfg from "../next.config";\nexport default cfg.headers;\n`,
    "next.config.json": `{"headers":[]}\n`,
  };
  const out = await migrate(files);
  assert.match(out["app/layout.tsx"]!, /import cfg from "\.\.\/app.config"/);
  assert.equal(out["lib/load.cjs"], undefined);
  assert.equal(out["lib/near.test.ts"], undefined);
  const { flagged } = await outputOf(files);
  for (const path of ["lib/load.cjs", "lib/near.test.ts"])
    assert.ok(flagged.some(({ file, why }) => file === path && /only follows unambiguous relative ESM/.test(why)), JSON.stringify(flagged));
});

test("an app whose Vitest has no config gets one, so tests don't load vite.config", async () => {
  const vitest = (extra = {}) => manifest({ devDependencies: { vitest: "4.0.0" }, ...extra });
  const out = await migrate({ "package.json": vitest() });
  assert.match(out["vitest.config.mts"]!, /defineConfig\(\{\n {2}resolve: \{\n {4}alias: \[/);
  assert.equal((await migrate({}))["vitest.config.mts"], undefined);
  assert.equal((await migrate({ "package.json": vitest({ scripts: { test: "vitest run --config tests/v.ts" } }) }))["vitest.config.mts"], undefined);
  assert.equal((await migrate({ "package.json": vitest(), "vitest.workspace.ts": "export default [];" }))["vitest.config.mts"], undefined);
});

test("a Vitest config in a folder above the app isn't hidden without a word", async () => {
  const files = {
    "package.json": JSON.stringify({ name: "root", private: true, workspaces: ["apps/*"] }),
    "vitest.config.ts": `import { defineConfig } from "vitest/config";\nexport default defineConfig({ test: { globals: true } });\n`,
    "apps/web/package.json": manifest({ devDependencies: { vitest: "4.0.0" } }), "apps/web/app/layout.tsx": LAYOUT, "apps/web/app/page.tsx": PAGE,
  };
  const options = { params: { ...MIGRATION_ONLY, app: "apps/web" } };
  const run = await runFixture(files, options);
  assert.equal(run.status, "succeeded", run.error ?? "");
  assert.equal((run.changes as Record<string, string>)["apps/web/vitest.config.mts"], undefined);
  assert.ok((run.output as { flagged: { file: string; line?: number; why: string }[] }).flagged.some(({ file, line, why }) =>
    file === "vitest.config.ts" && line === 1 && /used vitest\.config\.ts, the nearest config/.test(why)));
  const explicitlySelected = await runFixture({
    ...files,
    "apps/web/package.json": manifest({ devDependencies: { vitest: "4.0.0" }, scripts: { test: "vitest run --config ../../vitest.config.ts" } }),
  }, options);
  assert.equal(explicitlySelected.status, "succeeded", explicitlySelected.error ?? undefined);
  assert.equal((explicitlySelected.changes as Record<string, string>)["apps/web/vitest.config.mts"], undefined);
  assert.ok(!(explicitlySelected.output as { flagged: { why: string }[] }).flagged.some(({ why }) => /the nearest config/.test(why)));
});

test("a removed config referenced through an app alias is diagnosed by target, not by spelling", async () => {
  const flags = await flagsOf({
    "next.config.ts": "export default { trailingSlash: true }",
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: {
      "@settings": ["./next.config.ts"], "@settings-copy": ["./library/next.config.ts"],
      "~/*": ["./*"], "@options/*": ["./*.config.ts"],
    } } }),
    "library/next.config.ts": "export default {}",
    "lib/config.test.ts": `import settings from '@settings';
import decoy from '@settings-copy';
export { default as cfg } from '@options/next';
export { default as other } from '~/library/button';`,
  });
  assert.deepEqual(flags.filter(f => f.file === "lib/config.test.ts" && /app.config/.test(f.why)).map(f => f.line), [1, 3]);
});

test("a spread that reads the projected config cannot silently lose response policy", async () => {
  const files = { "next.config.mjs": `const original = {
    productionBrowserSourceMaps: true,
    async headers() { return [...(this.productionBrowserSourceMaps ? [{ source: '/folio', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] }] : [])] },
    async redirects() { const { productionBrowserSourceMaps } = this; return [...(productionBrowserSourceMaps ? [] : [])] },
    async rewrites() { return [...load(this)] },
    allowedDevOrigins: [...getOrigins()],
  };
  function load(cfg) { return [] }
  function getOrigins() { return ['mint.test'] }
  export default original;` };
  const flags = await flagsOf(files);
  assert.deepEqual(flags.filter(f => /spread/.test(f.why)).map(f => f.line), [3, 4, 5, 6]);
});

test("header method reading this gets its own projection warning even without another risky method", async () => {
  const config = `export default { productionBrowserSourceMaps: true,
    async headers() { return [...(this.productionBrowserSourceMaps ? [{ source: '/folio', headers: [{key:'X-Frame-Options',value:'DENY'}] }] : [])] },
  };`;
  const flags = await flagsOf({ "next.config.mjs": config });
  assert.ok(flags.some(f => f.line === 2 && /spread.*headers.*app.config/.test(f.why)));
});
