import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import { effectiveTsconfig } from "../tsconfig-paths.ts";
import { migrate, outputOf } from "./harness.ts";

type Config = NonNullable<ReturnType<Parameters<typeof effectiveTsconfig>[1]>>;
const entries = {
  "apps/site/tsconfig.json": { extends: ["../../configs/one", "@fixture/config"], compilerOptions: { strict: true } },
  "configs/one.json": { compilerOptions: { paths: { "lost/*": ["./not-inherited/*"] }, strict: false } },
  "node_modules/@fixture/config/package.json": { name: "@fixture/config", tsconfig: "./configs/bundler.json" },
  "node_modules/@fixture/config/configs/bundler.json": { extends: "./shared", compilerOptions: { emitDecoratorMetadata: true } },
  "node_modules/@fixture/config/configs/shared.json": { compilerOptions: { paths: { "pkg/*": ["../src/*"], "from-app/*": ["${configDir}/app/*"] } } },
} satisfies Record<string, Record<string, unknown>>;

function effective(files: Record<string, Record<string, unknown>>) {
  const name = "apps/site/tsconfig.json";
  const ours = effectiveTsconfig(name, path => files[path] as Config, path => Object.hasOwn(files, path), path => files[path]);
  // Ask the real compiler independently: no app deps or project files needed.
  const absolute = (path: string) => path.startsWith("/") ? path : `/fixture/${path}`;
  const readFile = (path: string) => {
    const found = files[absolute(path).slice("/fixture/".length)];
    return found ? JSON.stringify(found) : undefined;
  };
  const next = ts.getParsedCommandLineOfConfigFile(absolute(name), {}, {
    getCurrentDirectory: () => "/fixture",
    useCaseSensitiveFileNames: true,
    fileExists: path => readFile(path) !== undefined,
    readFile,
    readDirectory: () => [],
    onUnRecoverableConfigFileDiagnostic: diagnostic => assert.fail(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")),
  })!;
  assert.deepEqual(next.errors.filter(err => err.code !== 18003), []);
  assert.equal(ours.options.strict, next.options.strict);
  assert.equal(ours.options.emitDecoratorMetadata, next.options.emitDecoratorMetadata);
  assert.deepEqual(Object.keys(ours.appPaths), Object.keys(next.options.paths ?? {}));
  return ours;
}

test("later package extends replaces the whole paths map, keeping its declaring directory", () => {
  const result = effective(entries);
  assert.deepEqual(result.unresolved, []);
  assert.deepEqual(result.compilerPaths, {
    "pkg/*": ["../../node_modules/@fixture/config/src/*"],
    "from-app/*": ["./app/*"],
  });
  assert.deepEqual(result.compilerPaths, result.appPaths);
});

test("effective baseUrl anchors the child's paths, and child paths replace all inherited ones", () => {
  const result = effective({
    ...entries,
    "apps/site/tsconfig.json": { extends: ["../../configs/one.json", "@fixture/config"], compilerOptions: { paths: { "@/*": ["./pages/*"] } } },
    "node_modules/@fixture/config/configs/bundler.json": { extends: "./shared", compilerOptions: { baseUrl: "../../../../apps/site/src" } },
  });
  assert.deepEqual(result.unresolved, []);
  assert.equal(result.base, "apps/site/src");
  assert.deepEqual(result.compilerPaths, { "@/*": ["./pages/*"] });
  assert.deepEqual(result.appPaths, { "@/*": ["./src/pages/*"] });
});

test("missing and cyclic extends produce diagnostics rather than manufacturing an inherited map", () => {
  const files: Record<string, Config> = {
    "tsconfig.json": { extends: ["./base", "@missing/config"] },
    "base.json": { extends: "./tsconfig.json" },
  };
  const result = effectiveTsconfig("tsconfig.json", path => files[path], path => Object.hasOwn(files, path), () => undefined);
  assert.deepEqual(result.unresolved, ["circular extends at tsconfig.json", 'tsconfig.json: can\'t resolve "@missing/config"']);
  assert.deepEqual(result.compilerPaths, {});
});

test("an unreadable pnpm link can use a unique physical config, never choose between versions", () => {
  const store = "node_modules/.pnpm/@fixture+config@1.0.0/node_modules/@fixture/config";
  const files: Record<string, Config> = {
    "tsconfig.json": { extends: "@fixture/config" },
    [`${store}/tsconfig.json`]: { compilerOptions: { paths: { "cfg/*": ["./lib/*"] } } },
  };
  const read = (path: string) => files[path];
  const exists = (path: string) => Object.hasOwn(files, path);
  assert.deepEqual(effectiveTsconfig("tsconfig.json", read, exists, () => undefined, () => [store]).compilerPaths,
    { "cfg/*": [`./${store}/lib/*`] });
  assert.equal(effectiveTsconfig("tsconfig.json", read, exists, () => undefined, () => [store, "other-version"]).unresolved.length, 1);
});

test("does not fall back to an ancestor when the nearest pnpm store is ambiguous", () => {
  const files: Record<string, Config> = {
    "apps/site/tsconfig.json": { extends: "@fixture/config" },
    "node_modules/@fixture/config/tsconfig.json": { compilerOptions: { paths: { "unexpected/*": ["./lib/*"] } } },
  };
  const result = effectiveTsconfig("apps/site/tsconfig.json", path => files[path], path => Object.hasOwn(files, path),
    () => undefined, dir => dir === "apps/site" ? ["one", "two"] : []);
  assert.deepEqual(result.compilerPaths, {});
  assert.match(result.unresolved[0]!, /ambiguous pnpm store.*under apps\/site/);
});

test("rejects escaping package config targets without reading them or an ancestor fallback", () => {
  for (const target of ["./../../../../outside.json", ".\\..\\..\\..\\..\\outside.json", "/outside.json", "C:\\outside.json"]) {
    for (const manifest of [{ tsconfig: target }, { exports: { ".": { require: target } } }]) {
      const checked: string[] = [];
      const result = effectiveTsconfig("apps/site/tsconfig.json", () => ({ extends: "@fixture/config" }), path => {
        checked.push(path);
        return path === "apps/outside.json" || path === "node_modules/@fixture/config/tsconfig.json";
      }, path => path === "apps/site/node_modules/@fixture/config/package.json" ? manifest : undefined);
      assert.deepEqual(checked, []);
      assert.match(result.unresolved[0]!, /escapes the package/);
    }
  }
});

test("the writer retains split tsconfig aliases for TypeScript and Vite", async () => {
  const files = {
    "tsconfig.json": JSON.stringify({ extends: "./configs/base", compilerOptions: { strict: true } }),
    "configs/base.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["../src/*"] } } }),
  };
  const result = await migrate(files);
  const written = JSON.parse(result["tsconfig.json"]!);
  assert.equal(written.extends, "./configs/base");
  assert.deepEqual(written.compilerOptions.paths["@/*"], ["./src/*"]);
  assert.deepEqual(written.compilerOptions.paths["next/server"], ["./src/start/next/server.ts"]);
  assert.match(result["vite.config.ts"]!, /new URL\("\.\/src\/", import\.meta\.url\)/);
});

test("the writer leaves the entire config alone when the pnpm store is ambiguous", async () => {
  const files = {
    "tsconfig.json": `// Preserve this comment and the Next-specific settings until resolution is known.
{ "extends": "@fixture/config", "compilerOptions": { "plugins": [{ "name": "next" }] }, "include": [".next/types/**/*.ts"] }`,
    "node_modules/.pnpm/@fixture+config@1.0.0/node_modules/@fixture/config/package.json": "{}",
    "node_modules/.pnpm/@fixture+config@2.0.0/node_modules/@fixture/config/package.json": "{}",
  };
  assert.equal((await migrate(files))["tsconfig.json"], undefined);
  assert.ok((await outputOf(files)).flagged.some(flag => flag.file === "tsconfig.json" &&
    /ambiguous pnpm store.*entire config was left unchanged/.test(flag.why)));
});

test("a missing config package is flagged without overwriting paths that might come from it", async () => {
  const files = { "tsconfig.json": JSON.stringify({ extends: "@missing/config" }) };
  const result = await migrate(files);
  assert.equal(JSON.parse(result["tsconfig.json"]!).compilerOptions.paths, undefined);
  assert.ok((await outputOf(files)).flagged.some(flag => flag.file === "tsconfig.json" && flag.why.includes('can\'t resolve "@missing/config"')));
});
