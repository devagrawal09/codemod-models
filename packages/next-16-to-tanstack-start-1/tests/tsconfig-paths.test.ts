import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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

test("inherited TypeScript root files are relative to the config that selected them", () => {
  const files = {
    "apps/site/tsconfig.json": { extends: "../../configs/base.json" },
    "configs/base.json": { files: ["../apps/site/app/entry.ts", "${configDir}/env.d.ts"], include: ["../apps/site/components/**/*.ts"] },
  };
  const ours = effective(files);
  const config = ts.getParsedCommandLineOfConfigFile("/fixture/apps/site/tsconfig.json", {}, {
    getCurrentDirectory: () => "/fixture",
    useCaseSensitiveFileNames: true,
    fileExists: path => Object.hasOwn(files, path.slice(9)),
    readFile: path => JSON.stringify(files[path.slice(9) as keyof typeof files]),
    readDirectory: () => [],
    onUnRecoverableConfigFileDiagnostic: diagnostic => assert.fail(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")),
  })!;
  assert.equal(ours.hasInclude, true);
  assert.deepEqual(ours.rootFiles?.map(path => `/fixture/apps/site/${path.slice(2)}`), config.fileNames);
});

const require = createRequire(import.meta.url);
const declaration = "src/start/vite-env.d.ts";
const appInclude = ["app/**/*.ts"];
const appExclude = ["src", "app/ignored.ts"];
const baseExclude = ["../src", "../app/ignored.ts", "../unused"];
const baseFiles = ["../types/globals.d.ts"];

for (const { name, own, base, expectedRoots } of [
  {
    name: "authored include and exclude",
    own: { include: appInclude, exclude: appExclude },
    base: {},
    expectedRoots: ["app/entry.ts"],
  },
  {
    name: "authored include with inherited files and exclude",
    own: { include: appInclude },
    base: { include: ["../unused/**/*.ts"], files: baseFiles, exclude: baseExclude },
    expectedRoots: ["app/entry.ts", "types/globals.d.ts"],
  },
  {
    name: "inherited include, files and exclude",
    own: {},
    base: { include: ["../app/**/*.ts"], files: baseFiles, exclude: baseExclude },
    expectedRoots: ["app/entry.ts", "types/globals.d.ts"],
  },
  {
    name: "only inherited files",
    own: {},
    base: { files: ["../app/entry.ts", ...baseFiles] },
    expectedRoots: ["app/entry.ts", "types/globals.d.ts"],
  },
  {
    name: "implicit root discovery with inherited exclude",
    own: {},
    base: { exclude: baseExclude },
    expectedRoots: ["app/entry.ts", "tools/check.ts", "types/globals.d.ts"],
  },
]) {
  test(`marked image types are visible to tsc without changing other roots: ${name}`, async (t) => {
    const config = {
      extends: "./config/base.json",
      compilerOptions: { target: "es2022", module: "esnext", moduleResolution: "bundler", strict: true, skipLibCheck: true, types: [] },
      ...own,
    };
    const inputs = {
      "tsconfig.json": JSON.stringify(config),
      "config/base.json": JSON.stringify(base),
      "app/entry.ts": `import photo from "./photo.png"; export const width: number = photo.width;`,
      "app/photo.png": "fixture",
      "app/ignored.ts": "export const ignored: never = 0;",
      "src/ignored.ts": "export const ignored: never = 0;",
      "unused/ignored.ts": "export const ignored: never = 0;",
      "tools/check.ts": "export {};",
      "types/globals.d.ts": "declare const present: boolean;",
    };
    const output = await migrate(inputs);
    assert.match(output["app/entry.ts"]!, /photo\.png\?next-static-image/);
    const dir = mkdtempSync(join(tmpdir(), "next-static-image-tsconfig-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const put = (path: string, text: string) => {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    };
    for (const [path, text] of Object.entries(inputs)) put(path, text);
    for (const name of ["vite", "@types/react"]) {
      const link = join(dir, "node_modules", name);
      mkdirSync(dirname(link), { recursive: true });
      symlinkSync(dirname(require.resolve(`${name}/package.json`)), link, "junction");
    }
    const tsc = (...args: string[]) => {
      const run = spawnSync(process.execPath, [require.resolve("typescript/bin/tsc"), "--pretty", "false", ...args],
        { cwd: dir, encoding: "utf8" });
      if (run.error) throw run.error;
      return { status: run.status, log: run.stdout + run.stderr };
    };
    const roots = () => {
      const result = tsc("--showConfig");
      assert.equal(result.status, 0, result.log);
      return (JSON.parse(result.log).files as string[]).map(path => path.replace(/^\.\//, "")).sort();
    };
    assert.deepEqual(roots(), expectedRoots);

    // Isolate the app-side compiler project from route generation and Start's build dependencies.
    for (const path of ["app/entry.ts", declaration, "src/start/next/image-props.ts", "tsconfig.json"])
      put(path, output[path]!);
    const check = tsc("--noEmit");
    assert.equal(check.status, 0, check.log);
    assert.deepEqual(roots(), [...expectedRoots, declaration].sort());
    const migrated = JSON.parse(output["tsconfig.json"]!);
    assert.deepEqual(migrated.exclude, own.exclude);
    if (own.include || "include" in base || "files" in base)
      assert.deepEqual(migrated.include, own.include);

    // With the exact same marked import and declaration on disk, using an
    // include entry for the declaration still fails when exclude covers it.
    if (own.exclude || "exclude" in base) {
      const { files, ...withoutDeclarationRoot } = migrated;
      const retainedFiles = files.filter((path: string) => path !== declaration);
      if (retainedFiles.length) withoutDeclarationRoot.files = retainedFiles;
      if (own.include) withoutDeclarationRoot.include = [...own.include, declaration];
      put("tsconfig.json", JSON.stringify(withoutDeclarationRoot));
      const inverse = tsc("--noEmit");
      assert.equal(inverse.status, 2, inverse.log);
      assert.match(inverse.log, /error TS2307: Cannot find module '\.\/photo\.png\?next-static-image'/);
    }
  });
}
