import assert from "node:assert/strict";
import { test } from "node:test";
import { migrate, outputOf } from "./harness.ts";

test("replaces a conventional next/jest factory without flattening multi-project config", async () => {
  const files = {
    "jest.config.ts": `import type { Config } from "jest";
import nextJest from "next/jest.js";
const projectFrom = nextJest({
  // Original app root.
  dir: "./",
});
export default async () => {
  const project = await projectFrom({ testEnvironment: "jsdom" } satisfies Config)();
  project.transformIgnorePatterns = ["node_modules/(?!some-esm/)"];
  return { projects: [{ ...project, displayName: "America" }, { ...project, displayName: "Pacific" }] };
};
`,
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } } }),
  };
  const out = await migrate(files);
  const config = out["jest.config.ts"]!;
  assert.match(config, /from "\.\/src\/start\/jest\/config\.cjs"/);
  assert.ok(config.includes('nextJest.withStartDeps(["node_modules/(?!some-esm/)"])'));
  assert.match(config, /projects: \[\{ \.\.\.project, displayName: "America" \}, \{ \.\.\.project, displayName: "Pacific" \}\]/);
  const helper = out["src/start/jest/config.cjs"]!;
  assert.match(helper, /@next\/env/);
  assert.match(helper, /@swc\/jest/);
  assert.match(helper, /identity-obj-proxy/);
  assert.ok(helper.includes(`"^@/(.*)$": "<rootDir>/src/$1"`));
  assert.ok(helper.includes(JSON.stringify("^next/headers(?:\\.js)?$")));
  assert.ok(JSON.parse(out["package.json"]!).devDependencies["@swc/jest"]);
  assert.equal((await outputOf(files)).flagged.some((f) => f.file === "jest.config.ts"), false);
});

test("reports an actionable gap instead of guessing an arbitrary next/jest root", async () => {
  const files = {
    "jest.config.ts": `import factory from "next/jest"; export default factory({ dir: process.env.APP })({});`,
    "example.test.ts": `import { something } from "next/dist/private";`,
  };
  const out = await migrate(files);
  assert.equal(out["jest.config.ts"], undefined);
  const { flagged } = await outputOf(files);
  assert.ok(flagged.some((f) => f.file === "jest.config.ts" && /transformer.*moduleNameMapper/.test(f.why)));
  assert.ok(flagged.some((f) => f.file === "example.test.ts" && /no Start stand-in/.test(f.why)));
});
