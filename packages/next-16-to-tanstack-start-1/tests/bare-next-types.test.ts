import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { fixtureApp, runFixture } from "./harness.ts";

const testFile = "tests/config-contract.ts";
const config = `import type {
  Metadata,
  NextConfig as Config,
} from "next";
export const metadata: Metadata = { title: "Example" };
export const config: Config = {
  trailingSlash: true,
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "x-test", value: "ok" }] }];
  },
  async rewrites() {
    return [{ source: "/old", destination: "/new" }];
  },
  webpack(config, { dev, isServer }) {
    const yes: boolean = dev && isServer;
    return config;
  },
  async exportPathMap(defaultMap, { dev, dir, outDir }) {
    const yes: boolean = dev;
    const root: string = dir;
    const target: string | null = outDir;
    return defaultMap;
  },
};
`;
const badConfigs = `export const typo: Config = { trailingSlosh: true };
export const wrong: Config = { trailingSlash: "yes" };
export const wrongHeaders: Config = {
  async headers() { return [{ source: "/", headers: [{ key: "x" }] }]; },
};
export const wrongRewrites: Config = {
  async rewrites() { return [{ source: "/", destination: 42 }]; },
};
`;

const modules = fileURLToPath(new URL("../../../node_modules/", import.meta.url));
function typecheck(tree: Readonly<Record<string, string | null>>, file: string, withoutNext = false) {
  const dir = mkdtempSync(join(tmpdir(), "bare-next-types-"));
  try {
    symlinkSync(modules, join(dir, "node_modules"), "dir");
    for (const [path, text] of Object.entries(tree)) {
      if (text === null) continue;
      const output = join(dir, path);
      mkdirSync(dirname(output), { recursive: true });
      writeFileSync(output, text);
    }
    const program = ts.createProgram([join(dir, file)], {
      noEmit: true,
      strict: true,
      skipLibCheck: true,
      verbatimModuleSyntax: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.Preserve,
      types: [],
    });
    if (withoutNext)
      assert.ok(!program.getSourceFiles().some(source => source.fileName.replaceAll("\\", "/").includes("/node_modules/next/")),
        "the migrated file should not load Next declarations, including ambient declarations");
    return ts.getPreEmitDiagnostics(program).map(diagnostic => ({
      code: diagnostic.code,
      message: ts.flattenDiagnosticMessageText(diagnostic.messageText, " "),
    }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("real Next checks config keys and values and contextualizes callbacks; the migration reports the missing contract", async () => {
  const typesOnly = `import /* note */ type { Instrumentation, MetadataRoute, Viewport } from "next";
export type Supported = [Instrumentation.onRequestError, MetadataRoute.Robots, Viewport];
`;
  const files = fixtureApp({
    [testFile]: config + badConfigs,
    "lib/barrel.ts": `export { type NextConfig as Legacy, type Metadata } from "next";\n`,
    "lib/inline.ts": `import { type NextConfig as Legacy } from "next";\nexport type Options = Legacy;\n`,
    "lib/supported.ts": typesOnly,
    "lib/next.ts": `export type NextConfig = { valid: boolean };\n`,
    "lib/local.ts": `export type { NextConfig } from "./next";\n`,
    "next.config.ts": `import type { NextConfig } from "next";\nexport default { trailingSlash: true } satisfies NextConfig;\n`,
  });
  assert.deepEqual(typecheck({ [testFile]: config }, testFile), []);
  const invalid = typecheck({ [testFile]: config + badConfigs }, testFile);
  assert.deepEqual(invalid.map(({ code }) => code), [2561, 2322, 2322, 2322]);
  for (const [index, text] of ["trailingSlosh", "boolean", "value", "destination"].entries())
    assert.match(invalid[index]!.message, new RegExp(`\\b${text}\\b`));

  const run = await runFixture(files);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  const out = run.output as { flagged: Array<{file: string; line: number; why: string}> };
  const flags = out.flagged.filter(flag => flag.why.includes('from "next" has no migrated type')).toSorted(
    (a, b) => a.file.localeCompare(b.file) || a.line - b.line,
  );
  assert.deepEqual(flags.map(({ file, line }) => [file, line]), [
    ["lib/barrel.ts", 1],
    ["lib/inline.ts", 1],
    [testFile, 3],
  ]);
  for (const flag of flags)
    assert.match(flag.why, /NextConfig from "next" has no migrated type;.*config keys.*callback parameter types.*app\.config\.ts.*typecheck/);
  assert.equal(run.changes["lib/local.ts"], undefined);
  assert.match(run.changes["lib/supported.ts"]!, /from ["']\.\.\/src\/start\/metadata["']/);
  assert.equal(run.changes["next.config.ts"], null);
  const manifest = JSON.parse(run.changes["package.json"]!);
  for (const section of [manifest.dependencies, manifest.devDependencies])
    assert.ok(!Object.entries(section).some(([name, range]) => name === "next" || String(range).startsWith("npm:next@")));

  // This is a diagnostic, not type parity. The old missing-type error is
  // deliberately still visible; no permissive type or compiler suppression.
  const migrated = { ...files, ...run.changes };
  assert.match(run.changes[testFile]!, /from ["']\.\.\/src\/start\/metadata["']/);
  assert.deepEqual(typecheck(migrated, "lib/supported.ts"), []);
  const candidate = typecheck(migrated, testFile);
  assert.ok(candidate.some(d => d.code === 2305 && d.message.includes("NextConfig")), JSON.stringify(candidate));
  assert.ok(candidate.some(d => d.code === 7031 && d.message.includes("isServer")), JSON.stringify(candidate));
});

test("bare next file-size types keep their exact contracts, even without Pages API routes", async () => {
  const file = "lib/upload-limits.ts";
  const valid = `import type { FileSizeSuffix, ResponseLimit, SizeLimit as BodySize } from "next";
export const suffix: FileSizeSuffix = "kB";
export const numeric: BodySize = 128;
export const text: BodySize = "0.5MB";
export const limit: ResponseLimit = false;
export const enabled: ResponseLimit = "4mb";
`;
  const invalid = `export const badSuffix: FileSizeSuffix = "TBs";
export const badNumeric: BodySize = "128";
export const badToggle: BodySize = false;
export const badLimit: ResponseLimit = "automatic";
`;
  const sourceValid = { [file]: valid };
  const sourceInvalid = { [file]: valid + invalid };
  assert.deepEqual(typecheck(sourceValid, file), []);
  const rejected = typecheck(sourceInvalid, file);
  assert.deepEqual(rejected.map(({ code }) => code), [2322, 2322, 2322, 2322]);

  const files = fixtureApp(sourceValid);
  const run = await runFixture(files);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? "");
  assert.ok(!run.changes["src/start/pages-api.ts"], "type-only imports must not pull in the server runtime adapter");
  assert.match(run.changes[file]!, /from ["']\.\.\/src\/start\/metadata["']/);
  const migrated = { ...files, ...run.changes };
  assert.deepEqual(typecheck(migrated, file, true), []);
  assert.deepEqual(typecheck({ ...migrated, [file]: run.changes[file]! + invalid }, file, true), rejected);
  const out = run.output as { flagged: Array<{ file: string; why: string }> };
  assert.ok(!out.flagged.some(flag => flag.file === file && flag.why.includes("no migrated type")));

  // Only the comparison probe imports both declaration sets. Bidirectional exactness
  // catches changes not covered by the value samples (e.g. losing upper-case suffixes).
  const probe = "lib/size-type-parity.ts";
  const parity = `import type * as Source from "next";
import type * as Migrated from "../src/start/metadata";
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type Assert<T extends true> = T;
export type FileSizeParity = [
  Assert<Equal<Source.FileSizeSuffix, Migrated.FileSizeSuffix>>,
  Assert<Equal<Migrated.FileSizeSuffix, Source.FileSizeSuffix>>,
  Assert<Equal<Source.SizeLimit, Migrated.SizeLimit>>,
  Assert<Equal<Migrated.SizeLimit, Source.SizeLimit>>,
  Assert<Equal<Source.ResponseLimit, Migrated.ResponseLimit>>,
  Assert<Equal<Migrated.ResponseLimit, Source.ResponseLimit>>,
];
`;
  assert.deepEqual(typecheck({ ...migrated, [probe]: parity }, probe), []);
});
