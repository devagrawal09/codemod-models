import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { jestSetup, plainJestSetup, type JestSetupOptions } from "../jest-setup.ts";

type Config = {
  projects?: (string | Config)[];
  transformIgnorePatterns?: string[];
  modulePaths?: string[];
  moduleNameMapper?: Record<string, string | string[]>;
  transform?: Record<string, unknown>;
  testPathIgnorePatterns?: string[];
  watchPathIgnorePatterns?: string[];
};
type ConfigSource = Config | Promise<Config> | (() => Config | Promise<Config>);
type StartJest = {
  (options: { dir: string }): (config?: ConfigSource) => () => Promise<Config>;
  finalize(config: ConfigSource): () => Promise<Config>;
  withStartDeps(patterns: string[]): string[];
};

function load(options?: JestSetupOptions) {
  const envDirs: string[] = [];
  const require = Object.assign((specifier: string) => {
    if (specifier === "@next/env") return { loadEnvConfig: (dir: string) => envDirs.push(dir) };
    if (specifier === "node:path") return { resolve };
    throw new Error(`Unexpected require: ${specifier}`);
  }, { resolve: (specifier: string) => specifier });
  const module = { exports: undefined, require };
  runInNewContext(jestSetup({ "@/*": "./src/*", "@/specific/*": "./fixtures/*" }, options), { require, module });
  return { startJest: module.exports as unknown as StartJest, envDirs };
}

// Compare plain data from the generated CommonJS module's separate realm.
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const ignores = (patterns: string[] | undefined, path: string) =>
  patterns?.some((pattern) => new RegExp(pattern).test(path));

test("preserves Next's Jest defaults alongside the app's settings", async () => {
  const { startJest, envDirs } = load({
    baseUrl: "app/src",
    transpilePackages: ["@org/esm", "a.b", "geist"],
    experimentalDecorators: true,
    emitDecoratorMetadata: true,
    jsxImportSource: "@org/jsx",
  });
  const customConfig: Config = {
    modulePaths: ["<rootDir>/custom", resolve("app/src")],
    moduleNameMapper: { "^@/(.*)$": "<rootDir>/overridden/$1" },
    testPathIgnorePatterns: ["/fixtures/"],
    watchPathIgnorePatterns: ["/snapshots/"],
    transformIgnorePatterns: ["^/app/vendor/"],
  };
  const config = await startJest({ dir: "." })(async () => {
    assert.deepEqual(envDirs, [resolve(".")]);
    return customConfig;
  })();
  assert.deepEqual(plain(config.modulePaths), customConfig.modulePaths);
  assert.equal(config.moduleNameMapper?.["^@/(.*)$"], "<rootDir>/overridden/$1");
  assert.equal(config.moduleNameMapper?.["^@/specific/(.*)$"], "<rootDir>/fixtures/$1");
  assert.equal(config.moduleNameMapper?.["^server-only$"], "./style.cjs");
  assert.equal(config.moduleNameMapper?.["^@tanstack/react-start/server-only$"], "./style.cjs");
  assert.equal(config.moduleNameMapper?.["^client-only$"], undefined);
  assert.equal(config.moduleNameMapper?.["^@tanstack/react-start/client-only$"], undefined);
  for (const ignored of ["/node_modules/", "/.next/", "/.output/", "/fixtures/"]) {
    assert.ok(ignores(config.testPathIgnorePatterns, `/app${ignored}unused.test.ts`));
  }
  for (const ignored of ["/.next/", "/.output/", "/snapshots/"]) {
    assert.ok(ignores(config.watchPathIgnorePatterns, `/app${ignored}unused.ts`));
  }
  for (const ignored of [
    "/app/node_modules/cjs/index.js",
    "/app/node_modules/azb/index.js",
    "/app/node_modules/geistish/index.js",
    "/app/node_modules/.pnpm/cjs@1/node_modules/cjs/index.js",
    "/app/foo.module.scss",
    "/app/vendor/package.ts",
  ]) {
    assert.ok(ignores(config.transformIgnorePatterns, ignored), ignored);
  }
  for (const transpiled of [
    "/app/node_modules/geist/index.js",
    "/app/node_modules/a.b/index.js",
    "/app/node_modules/@org/esm/index.js",
    "/app/node_modules/.pnpm/@org+esm@1/node_modules/@org/esm/index.js",
    "/app/node_modules/.pnpm/geist@1/node_modules/geist/index.js",
  ]) {
    assert.equal(ignores(config.transformIgnorePatterns, transpiled), false, transpiled);
  }
  assert.deepEqual(plain(config.transform?.["^.+\\.tsx$"]), ["@swc/jest", {
    swcrc: false,
    configFile: false,
    jsc: {
      target: "es2022",
      parser: { syntax: "typescript", tsx: true, decorators: true },
      transform: {
        legacyDecorator: true,
        decoratorMetadata: true,
        react: { runtime: "automatic", importSource: "@org/jsx" },
      },
    },
  }]);
  const { startJest: withoutBaseUrl } = load();
  assert.equal((await withoutBaseUrl({ dir: "." })()()).modulePaths, undefined);
  const { startJest: withBaseUrl } = load({ baseUrl: "src" });
  assert.deepEqual(plain((await withBaseUrl({ dir: "app" })({ modulePaths: ["<rootDir>/custom"] })()).modulePaths),
    ["<rootDir>/custom", resolve("app/src")]);
});

test("finalizes the returned config and inline projects after postprocessing", async () => {
  const { startJest } = load();
  const ordinary = ["^/app/vendor/", String.raw`/node_modules/(?!some-esm/)`, String.raw`(foo)\1$`];
  const project: Config = Object.freeze({ transformIgnorePatterns: ordinary });
  const config: Config = Object.freeze({
    transformIgnorePatterns: ["/node_modules/"],
    projects: ["<rootDir>/external/jest.config.cjs", project, { transformIgnorePatterns: [] }, {}],
  });
  const finalized = await startJest.finalize(async () => config)();
  assert.equal(finalized.projects?.[0], config.projects?.[0]);
  const inlineProject = finalized.projects?.[1] as Config;
  for (const path of ["/app/node_modules/plain/index.js", "/app/vendor/index.js", "/some/foofoo"]) {
    assert.ok(ignores(inlineProject.transformIgnorePatterns, path), path);
  }
  assert.equal(ignores(inlineProject.transformIgnorePatterns, "/prefix/app/vendor/index.js"), false);
  for (const path of [
    "/app/node_modules/@tanstack/react-start/index.js",
    "/app/node_modules/.pnpm/@tanstack+react-start@1.170.0/node_modules/@tanstack/react-start/index.js",
    "/app/node_modules/.pnpm/srvx@1/node_modules/srvx/index.mjs",
    "/app/node_modules/cookie-es/index.mjs",
    "/app/node_modules/seroval-plugins/index.mjs",
  ]) {
    for (const entry of [finalized, inlineProject, finalized.projects?.[3] as Config]) {
      assert.equal(ignores(entry.transformIgnorePatterns, path), false, path);
    }
  }
  assert.equal(ignores(finalized.transformIgnorePatterns, "/app/node_modules/@other/foo/index.js"), true);
  assert.equal(ignores(finalized.transformIgnorePatterns, "/app/node_modules/srvx-extra/index.js"), true);
  assert.deepEqual(plain((finalized.projects?.[2] as Config).transformIgnorePatterns), []);
  assert.equal(project.transformIgnorePatterns, ordinary);
  assert.deepEqual(plain(await startJest.finalize(finalized)()), plain(finalized));
  assert.deepEqual(plain(await startJest.finalize(Promise.resolve(config))()), plain(finalized));
  assert.deepEqual(plain(startJest.withStartDeps(startJest.withStartDeps(ordinary))), plain(inlineProject.transformIgnorePatterns));
});

test("the Next Jest asset mock still owns marked image requests, not arbitrary queries", async () => {
  const { startJest } = load();
  const config = await startJest({ dir: "." })()();
  const mapped = (id: string) => Object.entries(config.moduleNameMapper ?? {})
    .find(([pattern]) => new RegExp(pattern).test(id))?.[1];
  for (const ext of ["png", "jpg", "jpeg", "webp", "avif", "ico", "bmp", "gif", "svg"]) {
    assert.equal(mapped(`./asset.${ext}`), "./asset.cjs");
    assert.equal(mapped(`./asset.${ext}?next-static-image`), "./asset.cjs");
    assert.equal(mapped(`./asset.${ext}?url`), undefined);
  }
  assert.equal(mapped("./entry.ts?next-static-image"), undefined);
});

test("plain Jest preserves mapper order and captures without treating user queries as image markers", () => {
  const module = { exports: {} };
  runInNewContext(plainJestSetup({}, true), { module, require: { resolve: (name: string) => name } });
  const wrap = module.exports as (config: Config) => Config;
  const map = { "^@/(.*)\\.png$": ["<rootDir>/fixtures/$1", "fallback"], "^.+\\.(png|PNG)$": "mock", "^@/(.*)$": "src/$1" };
  const entries = Object.entries(wrap({ moduleNameMapper: map }).moduleNameMapper!);
  const lookup = (id: string) => {
    for (const [pattern, target] of entries) {
      const match = id.match(new RegExp(pattern));
      if (match) return [target, ...match.slice(1)];
    }
    return [];
  };
  assert.deepEqual(lookup("@/card.png?next-static-image"), [["<rootDir>/fixtures/$1", "fallback"], "card"]);
  assert.deepEqual(lookup("./card.png?next-static-image"), ["mock", "png"]);
  assert.deepEqual(lookup("./card.PNG?next-static-image"), ["mock", "PNG"]);
  assert.deepEqual(lookup("@/card.png"), [["<rootDir>/fixtures/$1", "fallback"], "card"]);
  assert.deepEqual(lookup("@/card.png?url"), ["src/$1", "card.png?url"]);
  assert.deepEqual(lookup("./card.png?next-static-image&url"), []);
  assert.deepEqual(lookup("./card.js?next-static-image"), []);
  assert.doesNotMatch(plainJestSetup({}), /imageMappings/);
});

test("next/jest preserves uppercase extensions covered by an authored mapper", async () => {
  const { startJest } = load();
  const config = await startJest({ dir: "." })({ moduleNameMapper: { "^.+\\.PNG$": "uppercase" } })();
  const find = (id: string) => Object.entries(config.moduleNameMapper ?? {}).find(([pattern]) => new RegExp(pattern).test(id))?.[1];
  assert.equal(find("./badge.PNG?next-static-image"), "uppercase");
  assert.equal(find("./badge.PNG"), "uppercase");
  assert.equal(find("./badge.PNG?raw"), undefined);
});
