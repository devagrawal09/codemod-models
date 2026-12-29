import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { createRequire } from "node:module";
import { manifest, migrate, outputOf } from "./harness.ts";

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

test("a plain Jest config keeps its app transformer and gets scoped Start ESM handling", async () => {
  const files = {
    "jest.config.js": `// configuración
const config = {
  preset: "ts-jest",
  rootDir: ".",
  testEnvironment: "jsdom",
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
  transform: { "^.+\\\\.tsx?$": ["ts-jest", { tsconfig: "tsconfig.test.json" }] },
  transformIgnorePatterns: ["/node_modules/", "/vendor/"],
  setupFiles: ["<rootDir>/polyfills.cjs"],
};
export default config;
`,
  };
  const out = await migrate(files);
  assert.match(out["jest.config.js"]!, /^\/\/ configuración\nimport withStartJest from "\.\/src\/start\/jest\/config\.cjs";/);
  assert.match(out["jest.config.js"]!, /export default withStartJest\(config\);/);
  const deps = JSON.parse(out["package.json"]!).devDependencies;
  assert.ok(deps["@swc/jest"]);
  assert.equal(deps["@next/env"], undefined);
  const module = { exports: {} };
  runInNewContext(out["src/start/jest/config.cjs"]!, {
    module, require: { resolve: (name: string) => name },
  });
  const wrap = module.exports as (config: Record<string, unknown>) => {
    resolver: string; setupFiles: string[]; transform: Record<string, unknown>;
    transformIgnorePatterns: string[]; moduleNameMapper: Record<string, string>;
  };
  const broad = "^.+\\.[jt]sx?$";
  const transform = { [broad]: ["ts-jest", { tsconfig: "tsconfig.test.json" }] };
  const config = wrap({
    transform, moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1", "^next/cache(?:\\.js)?$": "<rootDir>/my-cache.ts" },
    setupFiles: ["app-polyfills"], transformIgnorePatterns: ["/node_modules/", "/vendor/"],
  });
  assert.equal(config.resolver, "./resolver.cjs");
  assert.deepEqual([...config.setupFiles], ["./web-platform.cjs", "app-polyfills"]);
  assert.equal(config.transform[broad], transform[broad]);
  assert.equal(config.moduleNameMapper["^@/(.*)$"], "<rootDir>/src/$1");
  assert.equal(config.moduleNameMapper["^next/cache(?:\\.js)?$"], "<rootDir>/my-cache.ts");
  const patterns = config.transformIgnorePatterns.map(pattern => new RegExp(pattern));
  const [firstPattern] = Object.keys(config.transform);
  const runtime = new RegExp(firstPattern!);
  assert.equal((config.transform[firstPattern!] as [string, unknown])[0], "@swc/jest");
  const firstMatch = (path: string) => Object.keys(config.transform).find(pattern => new RegExp(pattern).test(path));
  assert.equal(firstMatch("/app/src/owned.js"), broad);
  for (const path of [
    "/app/node_modules/nitro/dist/runtime/nitro.mjs",
    "/app/node_modules/@tanstack/react-start/dist/esm/index.js",
    "/app/node_modules/.pnpm/@tanstack+react-start@1/node_modules/@tanstack/react-start/dist/esm/index.js",
  ]) {
    assert.ok(runtime.test(path), path);
    assert.ok(!patterns.some(pattern => pattern.test(path)), path);
  }
  assert.equal(firstMatch("/app/node_modules/@tanstack/react-start/dist/esm/index.js"), firstPattern);
  for (const path of [
    "/app/node_modules/unrelated/file.js",
    "/app/node_modules/@tanstack/react-query/dist/index.js",
    "/app/node_modules/@tanstack/react-start/node_modules/unrelated/index.js",
    "/app/node_modules/@tanstack/react-start/src/uncompiled.ts",
    "/app/vendor/test.js",
  ]) {
    assert.ok(!runtime.test(path), path);
    assert.ok(patterns.some(pattern => pattern.test(path)), path);
  }
  const resolverModule = { exports: {} };
  runInNewContext(out["src/start/jest/resolver.cjs"]!, { module: resolverModule });
  const resolve = resolverModule.exports as (specifier: string, options: {
    conditions: string[];
    defaultResolver: (specifier: string, options: { conditions: string[] }) => string;
  }) => string;
  const original = new Error("require export not found");
  const options = {
    conditions: ["require"],
    defaultResolver: (_specifier: string, opts: { conditions: string[] }) => {
      if (opts.conditions.includes("import")) return "importable";
      throw original;
    },
  };
  assert.equal(resolve("@tanstack/react-start/server", options), "importable");
  for (const specifier of ["@tanstack/react-query", "@tanstack/react-start/unverified-subpath"])
    assert.throws(() => resolve(specifier, options), error => error === original);
  const { flagged } = await outputOf(files);
  assert.ok(flagged.some(flag => flag.file === "jest.config.js" && /scoped Start\/Nitro ESM/.test(flag.why)));
});

test("wraps a plain CJS ts-jest export without moving the strict directive", async () => {
  const cjs = { "jest.config.cjs": `"use strict";\nmodule.exports = { transform: { "^.+\\\\.tsx?$": "ts-jest" } };` };
  assert.match((await migrate(cjs))["jest.config.cjs"]!, /^"use strict";\nmodule\.exports = require\("\.\/src\/start\/jest\/config\.cjs"\)\(\{/);
});

test("leaves other Jest transforms, config shapes, and script-selected projects alone", async () => {
  const key = `"^.+\\\\.tsx?$"`;
  for (const config of [
    `{ transform: { ${key}: "babel-jest" } }`,
    `{ transform: { ${key}: ["ts-jest", { "useESM": true }] } }`,
    `{ transform: { ${key}: ["ts-jest", { ...options }] } }`,
    `{ transform: { ${key}: "ts-jest" }, resolver: "./app-resolver.cjs" }`,
    `{ transform: { ${key}: "ts-jest" }, projects: ["<rootDir>/external"] }`,
    `{ transform: { ${key}: "ts-jest", "jsx$": "babel-jest" } }`,
  ]) {
    const files = { "jest.config.js": `export default ${config};` };
    const out = await migrate(files);
    assert.equal(out["jest.config.js"], undefined, config);
    assert.equal(out["src/start/jest/config.cjs"], undefined, config);
    assert.ok((await outputOf(files)).flagged.some(flag => flag.file === "jest.config.js" && /left unchanged/.test(flag.why)), config);
  }
  const packageJson = manifest({ scripts: { test: "jest --config ./configs/jest.cjs" } });
  const scripted = { "package.json": packageJson, "jest.config.js": `export default { transform: { ${key}: "ts-jest" } };` };
  assert.equal((await migrate(scripted))["jest.config.js"], undefined);
  assert.ok((await outputOf(scripted)).flagged.some(flag => flag.file === "package.json" && /--config.*filename scan/.test(flag.why)));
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
