// Lists that kept .next out of commits, images, lint and formatting keep the migrated build's .output out too.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { ESLint } from "eslint";
import { fixtureApp, LAYOUT, manifest, migrate, outputOf, PAGE, runFixture } from "./harness.ts";

const why = /ESLint reads the bundles/;

test("ignore files that name .next name .output beside it, in the same form, once", async () => {
  const out = await migrate({
    ".gitignore": "# next.js\n/.next/\n/out/\n.next/cache\nnot!.next\n",
    ".dockerignore": "node_modules\n.next\n**/.next\n",
    ".prettierignore": ".next\n.output\n",
  });
  assert.equal(out[".gitignore"], "# next.js\n/.next/\n/.output/\n/out/\n.next/cache\nnot!.next\n");
  assert.equal(out[".dockerignore"], "node_modules\n.next\n.output\n**/.next\n");
  assert.equal(out[".prettierignore"], undefined);
  assert.equal((await migrate({ ".gitignore": "node_modules\n" }))[".gitignore"], undefined);
});

test("an app in a monorepo: the root's lists and its own", async () => {
  const out = await migrate({
    "package.json": JSON.stringify({ private: true, workspaces: ["apps/*"] }),
    "apps/web/package.json": manifest({}), "apps/web/app/layout.tsx": LAYOUT, "apps/web/app/page.tsx": PAGE,
    ".gitignore": "**/.next/\n", "apps/web/eslint.config.mjs": `export default [{ ignores: ["**/.next/**"] }];\n`,
    "app/layout.tsx": null, "app/page.tsx": null,
  } as never);
  assert.equal(out[".gitignore"], "**/.next/\napps/web/.output/\n");
  assert.equal(out["apps/web/eslint.config.mjs"], `export default [{ ignores: ["**/.next/**", ".output/**"] }];\n`);
});

test("a flat ESLint config and biome.json get the pattern in the same array", async () => {
  const out = await migrate({
    "eslint.config.mjs": `import { defineConfig, globalIgnores } from "eslint/config";\nconst é = "é"; export default defineConfig([globalIgnores(['.next/**', "out/**"]), { files: [".next"] , rules: {} }]);\n`,
    "biome.json": `{ "files": { "includes": ["**", "!.next", "!**/.next/**"] } }\n`,
  });
  assert.match(out["eslint.config.mjs"]!, /globalIgnores\(\['\.next\/\*\*', '\.output\/\*\*', "out\/\*\*"\]\)/);
  assert.match(out["biome.json"]!, /\["\*\*", "!\.next", "!\.output", "!\*\*\/\.next\/\*\*", "!\.output\/\*\*"\]/);
});

test("a config that relies on eslint-config-next's own ignore of .next is flagged, a string elsewhere isn't touched", async () => {
  const config = `import next from "eslint-config-next";\nconst name = ".next";\nexport default [...next];\n`;
  const app = { "eslint.config.mjs": config };
  assert.equal((await migrate(app))["eslint.config.mjs"], undefined);
  assert.ok((await outputOf(app)).flagged.some((flag) => why.test(flag.why)));
  assert.ok(!(await outputOf({ "eslint.config.mjs": `import next from "eslint-config-next";\nexport default [...next, { ignores: [".next/**"] }];\n` })).flagged.some((flag) => why.test(flag.why)));
});

test("every ignore list in a file, after any character, and no other array", async () => {
  const out = await migrate({
    "biome.json": `{ "linter": { "ignore": ["🚀", ".next"] }, "formatter": { "ignore": [".next"] } }\n`,
    "eslint.config.mjs": `const notIgnored = ['.next/**'];\nconst more = ".next/**";\nexport default [{ files: notIgnored, ignores: ["!.next/**", more, \`\.next/**\`] }, { ignores: [/* 🚀é */ ".next/**"] }, { rules: { x: ["error", { ignores: [".next"] }] } }];\n`,
  });
  assert.equal(out["biome.json"], `{ "linter": { "ignore": ["🚀", ".next", ".output"] }, "formatter": { "ignore": [".next", ".output"] } }\n`);
  assert.equal(out["eslint.config.mjs"], `const notIgnored = ['.next/**'];\nconst more = ".next/**";\nexport default [{ files: notIgnored, ignores: ["!.next/**", more, \`\.next/**\`] }, { ignores: [/* 🚀é */ ".next/**", ".output/**"] }, { rules: { x: ["error", { ignores: [".next"] }] } }];\n`);
  const { flagged } = await outputOf({ "eslint.config.mjs": `import next from "eslint-config-next"; // .output is not ignored\nexport default [...next];\n` });
  assert.ok(flagged.some((flag) => why.test(flag.why)));
});

test("line-file negations and output exceptions are not overwritten", async () => {
  const out = await migrate({
    ".gitignore": ".next/**\r\n!.next/report.txt\r\n.\\.next/**\r\n!.output/report.txt\r\n",
    ".dockerignore": "!.next/**\n",
    ".prettierignore": ".next/\n!.output/\n",
    ".eslintignore": ".next/\n!.next/fixture.ts\n",
  });
  assert.equal(out[".gitignore"], undefined, "don't add an ignore above an authored output exception or cover a source subtree with exceptions");
  assert.equal(out[".dockerignore"], undefined);
  assert.equal(out[".prettierignore"], undefined);
  assert.equal(out[".eslintignore"], undefined);
});

test("opaque lint lists and ordinary references to .output don't prove a global build ignore", async () => {
  const config = `import next from "eslint-config-next";\nconst rest = readPatterns();\nexport default [...next, { files: [".output/**"] }, { ignores: [".next/**", ...rest] }];\n`;
  const result = await outputOf({ "eslint.config.mjs": config });
  assert.equal((await migrate({ "eslint.config.mjs": config }))["eslint.config.mjs"], undefined);
  assert.ok(result.flagged.some(({ line, why }) => line === 1 && /ESLint reads the bundles/.test(why)));
  assert.ok(result.flagged.some(({ line, why }) => line === 3 && /computed patterns or exceptions/.test(why)));
});

test("a literal const used only by a real ignore list can carry the rule, not a shared selector", async () => {
  const out = await migrate({
    "eslint.config.mjs": `import { globalIgnores as excludeBuild } from "eslint/config";\nconst patterns = [".next/**"];\nconst selectors = [".next/**"];\nexport default [excludeBuild(patterns), { files: selectors }, { ignores: selectors }];\n`,
  });
  assert.equal(out["eslint.config.mjs"], `import { globalIgnores as excludeBuild } from "eslint/config";\nconst patterns = [".next/**", ".output/**"];\nconst selectors = [".next/**"];\nexport default [excludeBuild(patterns), { files: selectors }, { ignores: selectors }];\n`);
});

test("ignore policy does not treat a named archive or a sibling as the migrated app", async () => {
  const files = {
    ".gitignore": "/archive/.next/\n",
    "eslint.config.mjs": `export default [{ ignores: ["archive/.next/**"] }];\n`,
    "biome.json": `{ "files": { "includes": ["**", "!archive/.next/**"] } }\n`,
  };
  const out = await migrate(files);
  for (const path of Object.keys(files)) assert.equal(out[path], undefined, path);
});

const authoredRule = `{ files: ["**/*.js"], rules: { "no-unused-vars": "error" } }`;
const require = createRequire(import.meta.url);
const lintPaths = [".next/server/index.js", ".output/server/index.js", ".output/public/asset.js",
  "nested/.output/server/index.js", "authored.js"];

/** Check ESLint on a tree shaped like a completed build, including deliberate violations. */
async function checkEslint(
  file: string,
  check: (observed: (next: string) => Promise<(string | null)[][]>) => Promise<void>,
  paths = lintPaths,
) {
  const dir = await mkdtemp(join(tmpdir(), "output-ignores-"));
  try {
    await mkdir(join(dir, "node_modules"));
    await symlink(dirname(require.resolve("eslint/package.json")), join(dir, "node_modules", "eslint"), "junction");
    for (const file of paths) {
      await mkdir(dirname(join(dir, file)), { recursive: true });
      await writeFile(join(dir, file), "const unused = 1;\n");
    }
    let sequence = 0;
    await check(async (text) => {
      // ESLint and Node cache loaded config modules by filename.
      const configPath = join(dir, `${++sequence}-${file}`);
      await writeFile(configPath, text);
      const eslint = new ESLint({ cwd: dir, overrideConfigFile: configPath });
      return Promise.all(paths.map(async (path) => {
        if (await eslint.isPathIgnored(path)) return ["ignored"];
        return (await eslint.lintFiles([path]))[0]!.messages.map(({ ruleId }) => ruleId);
      }));
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const violation = ["no-unused-vars"];
const ignored = ["ignored"];

const ownedExports = [
  ["array identifier", "mjs",
    `const config = [{ ignores: [".next/**"] }, ${authoredRule}];\nexport default config;`],
  ["aliased ESLint helpers", "mjs",
    `import { defineConfig as define, globalIgnores as ignore } from "eslint/config";
const patterns = [".next/**"];
const config = define([ignore(patterns, "build"), ${authoredRule}]);
export /* flat */ default (config);`],
  ["nested owned config spreads and a named default", "mjs",
    `import { defineConfig } from "eslint/config";
const part = { ignores: ["**/.next/**"] };
const layer = [part];
const config = defineConfig([[...layer], ${authoredRule}]);
export { config as default };`],
  ["CommonJS identifier and require aliases", "cjs",
    `const { defineConfig: define, globalIgnores: ignore } = require("eslint/config");
const config = define(...[ignore([".next/**"]), ${authoredRule}]);
module["exports"] = config;`],
  ["TypeScript wrappers in both the export and initializer", "mts",
    `import * as flat from "eslint/config";
const config = (flat.defineConfig(flat.globalIgnores([".next/**"]), ${authoredRule}) satisfies unknown)!;
export default (config as typeof config);`],
  ["a TypeScript CommonJS namespace with an owned pattern spread", "cts",
    `const flat = require("eslint/config");
const patterns = ["./.next/**/*"];
const config = flat.defineConfig([flat.globalIgnores([...patterns]), { ignores: ["!docs/**"] }, ${authoredRule}]);
module.exports = (config satisfies unknown);`],
] as const;

for (const [name, ext, config] of ownedExports) {
  test(`ESLint keeps the build-only policy through ${name}`, async () => {
    const file = `eslint.config.${ext}`;
    await checkEslint(file, async (observed) => {
      assert.deepEqual(await observed(config), [ignored, violation, violation, violation, violation]);
      const out = (await migrate({ [file]: config }))[file] ?? config;
      assert.deepEqual(await observed(out), [ignored, ignored, ignored, violation, violation]);
      assert.equal((out.match(/\.output\/\*\*/g) ?? []).length, 1);
    });
  });
}

const unprovedExports = [
  ["scoped ignores", `const config = [${authoredRule}, { files: ["**/*.js"], ignores: [".next/**"], rules: { semi: ["error", "never"] } }];\nexport default config;`, 1],
  ["separate nested negation", `import { defineConfig } from "eslint/config";\nconst config = defineConfig([[{ ignores: [".next/*"] }],\n[{ ignores: ["!.next/server/", "!**/index.js"] }], ${authoredRule}]);\nexport default config;`, 2],
  ["an earlier output exception", `export default [{ ignores: [".output/**/*", "!.output/server/", "!.output/server/index.js"] },\n{ ignores: [".next/**"] }, ${authoredRule}];`, 2],
  ["an exception scoped by basePath", `export default [{ ignores: [".next/**"] },\n{ basePath: ".output", ignores: ["!server/index.js"] }, ${authoredRule}];`, 1],
  ["a sibling-scoped basePath", `export default [{ basePath: "nested", ignores: [".next/**"] }, ${authoredRule}];`, 1],
  ["an opaque config sibling", `const preset = () => [{ ignores: [".output/**/*", "!.output/server/", "!.output/server/index.js"] }];\nexport default [...preset(), { ignores: [".next/**"] }, ${authoredRule}];`, 2],
  ["a mutated config identifier", `const config = [{ ignores: [".next/**"] }, ${authoredRule}];\nconfig.push({ ignores: ["!.output/server/index.js"] });\nexport default config;`, 1],
  ["a config ignore only visible at a mutation", `const config = [${authoredRule}];\nconfig.push({ ignores: [".next/**"] });\nexport default config;`, 2],
  ["a pattern only visible at a mutation", `const patterns = [];\npatterns.push(".next/**");\nexport default [{ ignores: patterns }, ${authoredRule}];`, 2],
  ["a shared pattern with an authored selector", `const patterns = [".next/**"];\nconst config = [{ ignores: patterns }, { files: patterns, rules: { semi: "error" } }, ${authoredRule}];\nexport default config;`, 1],
  ["one array spread shared by a global and a scoped list", `const patterns = [".next/**"];\nexport default [{ ignores: [...patterns] }, { files: ["**/*.js"], ignores: [...patterns], rules: { semi: ["error", "never"] } }, ${authoredRule}];`, 1],
  ["a same-name helper without ESLint provenance", `const globalIgnores = (patterns) => ({ ignores: patterns });\nconst config = [globalIgnores([".next/**"]), ${authoredRule}];\nexport default config;`, 2],
  ["a local config factory", `function makeConfig() {\n  return [{ ignores: [".next/**"] }, ${authoredRule}];\n}\nexport default makeConfig();`, 2],
  ["an ambiguous object spread", `const scope = { basePath: "nested" };\nexport default [{ ignores: [".next/**"], ...scope }, ${authoredRule}];`, 2],
] as const;

for (const [name, config, expectedLine] of unprovedExports) {
  test(`ESLint leaves ${name} unchanged and points to the policy`, async () => {
    const file = "eslint.config.mjs";
    await checkEslint(file, async (observed) => {
      const before = await observed(config);
      assert.ok(before[1]!.includes("no-unused-vars"), "the authored output exception must be live before migration");
      assert.ok(before[3]!.includes("no-unused-vars"), "the nested output violation must be live");
      assert.ok(before[4]!.includes("no-unused-vars"), "the authored violation must be live");
      const run = await runFixture(fixtureApp({ [file]: config }));
      assert.equal(run.status, "succeeded");
      assert.deepEqual(await observed(run.changes[file] ?? config), before);
      assert.equal(run.changes[file], undefined);
      const { flagged } = run.output as Awaited<ReturnType<typeof outputOf>>;
      assert.ok(flagged.some(({ file: path, line, why }) => path === file && line === expectedLine && why.includes(".output")), JSON.stringify(flagged));
    });
  });
}

test("a root ESLint config carries the recursive policy only to the selected app's output", async () => {
  const file = "eslint.config.mjs";
  const config = `const config = [{ ignores: ["**/.next/**"] }, ${authoredRule}];\nexport default config;`;
  const workspace = {
    "package.json": JSON.stringify({ private: true, workspaces: ["apps/*"] }),
    "apps/site/package.json": manifest({}), "apps/site/app/layout.tsx": LAYOUT, "apps/site/app/page.tsx": PAGE,
    "app/layout.tsx": null, "app/page.tsx": null,
    [file]: config,
  };
  await checkEslint(file, async (observed) => {
    assert.deepEqual(await observed(config), [ignored, violation, violation, violation, violation]);
    const out = (await migrate(workspace as never))[file] ?? config;
    assert.deepEqual(await observed(out), [ignored, ignored, violation, violation, violation]);
    assert.match(out, /"apps\/site\/\.output\/\*\*"/);
  }, ["apps/site/.next/server/index.js", "apps/site/.output/server/index.js", "apps/other/.output/server/index.js",
    ".output/server/index.js", "apps/site/authored.js"]);
});

test("an opaque exported preset can keep an authored file below the build directory", async () => {
  const config = `import layers from './layers.mjs';
const config = [
  { ignores: ['**/.next/**', 'apps/picked/.output/**/*'] },
  ...layers(),
  { files: ['**/*.js'], ignores: ['**/.next/**'], rules: { 'no-alert': 'error' } },
];
export default config;`;
  for (const preset of [`{ ignores: ['!apps/picked/.output/keep.js'] }`, `{ rules: { semi: 'error' } }`]) {
    const run = await runFixture({
      "package.json": JSON.stringify({ private: true, workspaces: ["apps/*"] }),
      "apps/picked/package.json": manifest({}), "apps/picked/app/layout.tsx": LAYOUT, "apps/picked/app/page.tsx": PAGE,
      "eslint.config.mjs": config, "layers.mjs": `export default () => [${preset}];`,
    });
    assert.equal(run.status, "succeeded");
    assert.equal(run.changes["eslint.config.mjs"], undefined);
    const { flagged } = run.output as Awaited<ReturnType<typeof outputOf>>;
    const warnings = flagged.filter(item => item.file === "eslint.config.mjs");
    assert.ok(warnings.some(item => item.line === 3 && item.why.includes("apps/picked/.output/**") && /exceptions/.test(item.why)));
    assert.ok(warnings.some(item => item.line === 5 && /scoped|local/.test(item.why)));
  }
});
