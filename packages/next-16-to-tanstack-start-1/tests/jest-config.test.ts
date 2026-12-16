import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { createRequire } from "node:module";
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
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"], "@/test/*": ["./fixtures/*"] } } }),
  };
  const out = await migrate(files);
  const config = out["jest.config.ts"]!;
  assert.match(config, /from "\.\/src\/start\/jest\/config\.cjs"/);
  assert.match(config, /export default nextJest\.finalize\(async \(\) =>/);
  assert.match(config, /project\.transformIgnorePatterns = \["node_modules\/\(\?!some-esm\/\)"\]/);
  assert.match(config, /projects: \[\{ \.\.\.project, displayName: "America" \}, \{ \.\.\.project, displayName: "Pacific" \}\]/);
  const helper = out["src/start/jest/config.cjs"]!;
  assert.match(helper, /@next\/env/);
  assert.match(helper, /@swc\/jest/);
  assert.match(helper, /identity-obj-proxy/);
  assert.ok(helper.includes(`"^@/(.*)$": "<rootDir>/src/$1"`));
  assert.ok(helper.indexOf("^@/test/(.*)$") < helper.indexOf("^@/(.*)$"));
  assert.ok(helper.includes(JSON.stringify("^next/headers(?:\\.js)?$")));
  assert.ok(JSON.parse(out["package.json"]!).devDependencies["@swc/jest"]);
  assert.equal((await outputOf(files)).flagged.some((f) => f.file === "jest.config.ts"), false);
});

test("finalizes spread and CommonJS exports and flags external projects", async () => {
  const files = {
    "jest.config.cjs": `const factory = require("next/jest");
const project = factory({ dir: "." })({});
module.exports = async () => ({ ...(await project()), transformIgnorePatterns: ["vendor/"], projects: ["./other"] });`,
    "jsconfig.json": JSON.stringify({ compilerOptions: { baseUrl: "src", paths: { "@/*": ["./*"] },
      experimentalDecorators: true, emitDecoratorMetadata: true, jsxImportSource: "react" } }),
    "next.config.mjs": `export default {
  transpilePackages: ["lodash-es"],
  compiler: { emotion: true },
  modularizeImports: { pkg: { transform: "pkg/{{member}}" } },
  experimental: { swcPlugins: [ ["swc-plugin-foo", {}] ] },
};`,
  };
  const out = await migrate(files);
  assert.match(out["jest.config.cjs"]!, /require\("\.\/src\/start\/jest\/config\.cjs"\)/);
  assert.match(out["jest.config.cjs"]!, /module\.exports = factory\.finalize\(async \(\) => \(\{ \.\.\.\(await project\(\)\), transformIgnorePatterns:/);
  const setup = out["src/start/jest/config.cjs"]!;
  assert.ok(setup.includes('"^@/(.*)$": "<rootDir>/src/$1"'));
  assert.ok(setup.includes('const baseUrl = "src"'));
  assert.match(setup, /lodash/);
  assert.match(setup, /"legacyDecorator":true,"decoratorMetadata":true/);
  assert.match(setup, /"importSource":"react"/);
  const { flagged } = await outputOf(files);
  assert.ok(flagged.some((entry) => /external Jest project configs/.test(entry.why)));
  for (const option of ["compiler", "modularizeImports", "swcPlugins"]) {
    assert.ok(flagged.some((entry) => entry.why.includes(`Jest transformer used ${option}`)));
  }
});

test("Jest gets missing Web Platform APIs without replacing its environment's existing globals", async () => {
  const out = await migrate({
    "jest.config.ts": `import nextJest from "next/jest"; export default nextJest({ dir: "." })({});`,
  });
  const require = createRequire(import.meta.url);
  const module = { exports: {}, require };
  runInNewContext(out["src/start/jest/node-web-platform.cjs"]!, {
    require,
    globalThis,
    module,
  });
  const provided = class TestHeaders {};
  const sandbox = { Headers: provided };
  runInNewContext(out["src/start/jest/web-platform.cjs"]!, {
    module: { require: (name: string) => {
      assert.equal(name, "node:module");
      return { createRequire: () => () => module.exports };
    } },
    __filename: "/fixtures/start/jest/web-platform.cjs",
    globalThis: sandbox,
  });
  assert.equal(sandbox.Headers, provided);
  assert.equal(Object.getOwnPropertyDescriptor(sandbox, "ByteLengthQueuingStrategy")?.value, ByteLengthQueuingStrategy);
  assert.equal(Object.getOwnPropertyDescriptor(sandbox, "Request")?.value, Request);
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

test("the Jest env helper does not copy a catalog reference for a different package", async () => {
  const out = await migrate({
    "package.json": JSON.stringify({ name: "root", private: true, packageManager: "pnpm@10.25.0", dependencies: { next: "catalog:", react: "19.2.7", "react-dom": "19.2.7" } }),
    "pnpm-workspace.yaml": `packages: []\ncatalog:\n  next: 16.4.6\n`,
    "jest.config.ts": `import factory from "next/jest"; export default factory({ dir: "./" })({});`,
  });
  assert.match(JSON.parse(out["package.json"]!).devDependencies["@next/env"], /^\^?16\./);
});

test("whole-file action rewrites fail loudly if another writer claims the module", async () => {
  await assert.rejects(migrate({
    "jest.config.ts": `"use server";
import nextJest from "next/jest";
export async function example() { return 1; }
export default nextJest({ dir: "." })({});
`,
  }), /jest\.config\.ts: the action\/instrumentation rewrite owns the whole file, but another migration step also planned to edit it/);
});
