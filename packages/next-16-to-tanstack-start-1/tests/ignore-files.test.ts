// Lists that kept .next out of commits, images, lint and formatting keep the migrated build's .output out too.
import assert from "node:assert/strict";
import { test } from "node:test";
import { LAYOUT, manifest, migrate, outputOf, PAGE } from "./harness.ts";

const why = /ESLint reads the bundles/;

test("ignore files that name .next name .output beside it, in the same form, once", async () => {
  const out = await migrate({
    ".gitignore": "# next.js\n/.next/\n/out/\n.next/cache\n",
    ".dockerignore": "node_modules\n.next\n**/.next\n",
    ".prettierignore": ".next\n.output\n",
  });
  assert.equal(out[".gitignore"], "# next.js\n/.next/\n/.output/\n/out/\n.next/cache\n");
  assert.equal(out[".dockerignore"], "node_modules\n.next\n.output\n**/.next\n**/.output\n");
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
  assert.equal(out[".gitignore"], "**/.next/\n**/.output/\n");
  assert.equal(out["apps/web/eslint.config.mjs"], `export default [{ ignores: ["**/.next/**", "**/.output/**"] }];\n`);
});

test("a flat ESLint config and biome.json get the pattern in the same array", async () => {
  const out = await migrate({
    "eslint.config.mjs": `import { defineConfig, globalIgnores } from "eslint/config";\nconst é = "é"; export default defineConfig([globalIgnores(['.next/**', "out/**"]), { files: [".next"] , rules: {} }]);\n`,
    "biome.json": `{ "files": { "includes": ["**", "!.next", "!**/.next/**"] } }\n`,
  });
  assert.match(out["eslint.config.mjs"]!, /globalIgnores\(\['\.next\/\*\*', '\.output\/\*\*', "out\/\*\*"\]\)/);
  assert.match(out["biome.json"]!, /\["\*\*", "!\.next", "!\.output", "!\*\*\/\.next\/\*\*", "!\*\*\/\.output\/\*\*"\]/);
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
