import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtureApp, manifest, runFixture } from "./harness.ts";

const table = `import type { StaticImageData } from "next/image";
import amber from "@media/amber/spot.png";
import * as teal from "./teal/spot.png";
import background from "./teal/spot.png?url";
export { default as badge } from "./teal/spot.png";
export const byColor: Record<string, StaticImageData> = { amber, teal: teal.default };
export const all: StaticImageData[] = [amber, teal.default];
export const lazy = () => import("./teal/spot.png");
export const style = "url(" + background + ")";`;
const files = {
  "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@media/*": ["./public/*"] } }, include: ["app/**/*.tsx", "art/**/*.ts"] }),
  "public/amber/spot.png": "fixture",
  "art/teal/spot.png": "fixture",
  "art/table.ts": table,
};

test("stock Next image modules retain the object at import, not at a particular use site", async () => {
  const result = await runFixture(fixtureApp({ ...files,
    "next.config.ts": `import type { NextConfig } from "next"; const config: NextConfig = { images: { unoptimized: true } }; export default config;`,
  }));
  assert.equal(result.status, "succeeded", result.error);
  const out = result.changes;
  assert.match(out["art/table.ts"]!, /@media\/amber\/spot\.png\?next-static-image/);
  assert.equal(out["art/table.ts"]!.match(/teal\/spot\.png\?next-static-image/g)?.length, 3);
  assert.ok(out["art/table.ts"]!.includes('from "./teal/spot.png?url"'));
  assert.match(out["src/start/vite-env.d.ts"]!, /declare module "\*\?next-static-image"/);
  assert.match(out["vite.config.ts"]!, /staticImages\(\)/);
  assert.equal(JSON.parse(out["package.json"]!).devDependencies["image-size"], "2.4.0");
});

for (const [name, config] of [
  ["disabled stock loader", "{ images: { disableStaticImages: true } }"],
  ["unknown images", "{ images: settings }"],
  ["custom webpack loader", "{ webpack(config) { return config; } }"],
  ["custom turbopack loader", "{ turbopack: { rules: { '*.png': ['loader'] } } }"],
]) test(`do not assume Next image objects with ${name}`, async () => {
  const run = await runFixture(fixtureApp({ ...files, "next.config.mjs": `export default ${config};` }));
  assert.equal(run.status, "succeeded", run.error);
  assert.doesNotMatch(run.changes["art/table.ts"] ?? table, /next-static-image/);
  assert.equal(run.changes["src/start/static-images.ts"], undefined);
  assert.ok(run.steps.some(step => JSON.stringify(step.result ?? {}).includes("stock image loader")));
});

test("project declarations, unresolved aliases, package assets and missing files stay unmarked", async () => {
  const source = `import logo from './logo.svg';
import thirdParty from 'art-pack/small.jpg';
import missing from './missing.png';
import orphan from '@remote/pixel.png';
import queried from './logo.svg?component';
export const images = [logo, thirdParty, missing, orphan, queried];`;
  const run = await runFixture(fixtureApp({
    "env.d.ts": `declare module '*.svg' { const icon: () => string; export default icon; }`,
    "art/logo.svg": "fixture",
    "art/table.ts": source,
  }));
  assert.equal(run.status, "succeeded", run.error);
  assert.equal(run.changes["art/table.ts"] ?? source, source);
  assert.equal(run.changes["src/start/static-images.ts"], undefined);
  const output = JSON.stringify(run.output);
  assert.match(output, /project declaration/);
  assert.match(output, /one local image/);
});

test("root document imports and route imports use the same loader and retain the original file", async () => {
  const run = await runFixture(fixtureApp({
    "app/photo.jpg": "fixture",
    "app/layout.tsx": `import poster from './photo.jpg';
export default function Layout({children}) {return <html><body><img src={poster.src} />{children}</body></html>}`,
    "app/page.tsx": `import * as poster from './photo.jpg';
export default function Page() {return <main>{poster.default.width}</main>}`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  for (const file of ["app/layout.tsx", "app/page.tsx"]) assert.match(run.changes[file]!, /photo\.jpg\?next-static-image/);
  assert.equal(run.changes["app/photo.jpg"], undefined);
});

test("an image used only on a document attribute follows its import to the root route", async () => {
  const run = await runFixture(fixtureApp({
    "app/photo.jpg": "fixture",
    "app/layout.tsx": `import poster from './photo.jpg';
export default function Layout({children}) {return <html><body data-poster={poster.src}>{children}</body></html>}`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  assert.match(run.changes["src/routes/__root.tsx"]!, /app\/photo\.jpg\?next-static-image/);
  assert.doesNotMatch(run.changes["app/layout.tsx"]!, /photo\.jpg/);
});

test("a dynamic image request inside retained document children survives shell unwrapping", async () => {
  const run = await runFixture(fixtureApp({
    "app/photo.jpg": "fixture",
    "app/layout.tsx": `export default async function Layout({children}) {return <html><body><img src={(await import('./photo.jpg')).default.src}/>{children}</body></html>}`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  assert.match(run.changes["app/layout.tsx"]!, /photo\.jpg\?next-static-image/);
});

test("resolution requires an image file, not a similarly named directory or a non-image target", async () => {
  const source = `import directory from './poster.png';
import code from 'substitute.jpg';
import packageImport from '#alias/photo.png';
export { directory, code, packageImport };`;
  const run = await runFixture(fixtureApp({
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "substitute.jpg": ["./app/index.ts"], "#alias/*": ["./art/*"] } } }),
    "app/poster.png/index.js": "export default 42;",
    "app/index.ts": "export default 7;",
    "art/photo.png": "fixture",
    "app/gallery.ts": source,
  }));
  assert.equal(run.status, "succeeded", run.error);
  assert.equal(run.changes["app/gallery.ts"] ?? source, source);
  assert.equal(run.changes["src/start/static-images.ts"], undefined);
  for (const site of ["./poster.png", "substitute.jpg", "#alias/photo.png"])
    assert.ok(JSON.stringify(run.output).includes(`Static image ${site} left unchanged`));
});

test("a TypeScript assertion before a dynamic asset import isn't JSX", async () => {
  const run = await runFixture(fixtureApp({
    "app/photo.png": "fixture",
    "app/gallery.ts": `export const load = () => (<unknown>import('./photo.png'));`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  assert.match(run.changes["app/gallery.ts"]!, /photo\.png\?next-static-image/);
});

test("a separate Vitest config resolves the original image IDs instead of loading the application image plugin", async () => {
  const run = await runFixture(fixtureApp({ ...files,
    "vitest.config.ts": `import { defineConfig } from 'vitest/config'; export default defineConfig({});`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  assert.match(run.changes["vitest.config.ts"]!, /name: "next-static-image-test-ids"/);
  assert.doesNotMatch(run.changes["vitest.config.ts"]!, /staticImages\(\)/);
  assert.doesNotMatch(JSON.stringify(run.output), /Vitest static image compatibility was not added/);
});

for (const [config, reason] of [
  ["defineConfig(() => ({}))", /does not directly export defineConfig/],
  ["defineConfig({ ...common })", /spread, computed or duplicate keys/],
  ["defineConfig({ plugins: sharedPlugins })", /plugins is not a literal array/],
  ["defineConfig({ test: { projects: ['./sub/vitest.config.ts'] } })", /selects separate Vitest projects/],
  ["defineConfig({ resolve: { alias: sharedAliases } })", /resolve.alias is not a literal array or object/],
] as const) test(`flag an unsupported Vitest config: ${config}`, async () => {
  const codemod = await runFixture(fixtureApp({
    ...files,
    "vitest.config.ts": `import { defineConfig } from 'vitest/config'; export default ${config};`,
  }));
  assert.equal(codemod.status, "succeeded", codemod.error);
  const configOutput = codemod.changes["vitest.config.ts"];
  assert.doesNotMatch(configOutput ?? "", /next-static-image-test-ids/);
  if (config.includes("plugins: sharedPlugins")) assert.match(configOutput ?? "", /src\/start\/metadata\.ts/);
  assert.match(codemod.changes["art/table.ts"]!, /next-static-image/);
  const flags = (codemod.output as { flagged: { file: string; why: string }[] }).flagged;
  assert.ok(flags.some(flag => flag.file === "vitest.config.ts" && reason.test(flag.why)));
});

test("flag script-selected and workspace Vitest configs without guessing which local file runs", async () => {
  const config = `import { defineConfig } from 'vitest/config'; export default defineConfig({});`;
  for (const [extra, file, reason] of [
    [{
      "package.json": manifest({ scripts: { test: "vitest run --config test/custom.ts" } }),
      "test/custom.ts": config,
    }, "package.json", /explicitly selects its config, root or workspace/],
    [{ "vitest.workspace.ts": `export default ["test/custom.ts"];` }, "vitest.workspace.ts", /external Vitest workspace/],
  ] as const) {
    const run = await runFixture(fixtureApp({ ...files, "vitest.config.ts": config, ...extra }));
    assert.equal(run.status, "succeeded", run.error);
    assert.match(run.changes["vitest.config.ts"] ?? "", /src\/start\/metadata\.ts/);
    assert.doesNotMatch(run.changes["vitest.config.ts"] ?? "", /next-static-image-test-ids/);
    assert.equal(run.changes["test/custom.ts"], undefined);
    const flags = (run.output as { flagged: { file: string; why: string }[] }).flagged;
    assert.ok(flags.some(flag => flag.file === file && reason.test(flag.why)));
  }
});

test("Vitest does not get the image compatibility hook when no imports were marked", async () => {
  const run = await runFixture(fixtureApp({
    "package.json": manifest({ devDependencies: { vitest: "4.1.9" } }),
    "art/badge.png": "fixture",
    "art/image.ts": `export { default } from "./badge.png?raw";`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  assert.equal(run.changes["art/image.ts"], undefined);
  assert.doesNotMatch(run.changes["vitest.config.mts"]!, /next-static-image-test-ids/);
  assert.doesNotMatch(JSON.stringify(run.output), /Vitest static image compatibility was not added/);
});

test("a dynamic image used to compute document attributes is marked in both copies", async () => {
  const run = await runFixture(fixtureApp({
    "app/photo.png": "fixture",
    "app/layout.tsx": `export default async function Layout({children}) {
  const { default: photo } = await import('./photo.png');
  return <html><body data-poster={photo.src}>{children}</body></html>;
}`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  assert.equal(run.changes["app/layout.tsx"]!.match(/photo\.png\?next-static-image/g)?.length, 2);
});

test("router provider conversion retains image markers in the rewritten test", async () => {
  const run = await runFixture(fixtureApp({
    "app/photo.png": "fixture",
    "app/gallery.test.tsx": `import { render } from "@testing-library/react";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import photo from "./photo.png";
test("gallery", () => {
  render(<PathnameContext.Provider value="/"><img src={photo.src}/></PathnameContext.Provider>);
});`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  const converted = run.changes["app/gallery.test.tsx"]!;
  assert.doesNotMatch(converted, /PathnameContext\.Provider/);
  assert.match(converted, /photo\.png\?next-static-image/);
});

test("a restricted inherited files list also includes the adapter's types without dropping a root", async () => {
  const run = await runFixture(fixtureApp({
    "tsconfig.json": JSON.stringify({ extends: "./config/base.json" }),
    "config/base.json": JSON.stringify({ files: ["../app/entry.ts", "../app/types.d.ts"] }),
    "app/entry.ts": `export { default } from './photo.png';`,
    "app/types.d.ts": `declare const theme: string;`,
    "app/photo.png": "fixture",
  }));
  assert.equal(run.status, "succeeded", run.error);
  assert.deepEqual(JSON.parse(run.changes["tsconfig.json"]!).files, ["./app/entry.ts", "./app/types.d.ts", "src/start/vite-env.d.ts"]);
});

test("moved document declarations resolve their marked image from the generated route", async () => {
  const run = await runFixture(fixtureApp({
    "app/photo.png": "fixture",
    "app/layout.tsx": `const photo = (await import('./photo.png')).default;
const label = './photo.png?next-static-image';
export default function Layout({children}) {
  return <html><body data-poster={photo.src} data-label={label}>{children}</body></html>;
}`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  const root = run.changes["src/routes/__root.tsx"]!;
  assert.match(root, /import\("\.\.\/\.\.\/app\/photo\.png\?next-static-image"\)/);
  assert.ok(root.includes("const label = './photo.png?next-static-image';"));
});

const dotAlias = {
  "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { ".media/*": ["./app/*"] } } }),
  "app/photo.png": "fixture",
};

test("dot-prefixed bare path aliases are not marked as relative image imports", async () => {
  const source = `import photo from '.media/photo.png'; export default photo;`;
  const run = await runFixture(fixtureApp({ ...dotAlias, "app/media.ts": source }));
  assert.equal(run.status, "succeeded", run.error);
  assert.equal(run.changes["app/media.ts"] ?? source, source);
  assert.match(JSON.stringify(run.output), /Static image \.media\/photo\.png left unchanged/);
});

test("rebasing moved declarations leaves dot-prefixed bare requests alone", async () => {
  const run = await runFixture(fixtureApp({ ...dotAlias,
    "app/layout.tsx": `const local = (await import('./photo.png')).default;
const foreign = (await import('.media/photo.png?next-static-image')).default;
export default function Layout({children}) {
  return <html><body data-poster={local.src} data-cover={foreign.src}>{children}</body></html>;
}`,
  }));
  assert.equal(run.status, "succeeded", run.error);
  const root = run.changes["src/routes/__root.tsx"]!;
  assert.match(root, /import\("\.\.\/\.\.\/app\/photo\.png\?next-static-image"\)/);
  assert.match(root, /import\(['"]\.media\/photo\.png\?next-static-image['"]\)/);
});

test("report existing static image marker imports without changing authored queries", async () => {
  const source = `import generated from './tile.png';
import authored from './tile.png?next-static-image';
export { default as decoration } from './tile.png?next-static-image&url';
export const later = () => import('./tile.png?next-static-image');
export const note = './tile.png?next-static-image';
export { generated, authored };`;
  const result = await runFixture(fixtureApp({ "art/tile.png": "fixture", "art/tile.ts": source }));
  assert.equal(result.status, "succeeded", result.error);
  const flags = (result.output as { flagged: { file: string; line: number; why: string }[] }).flagged;
  assert.deepEqual(flags.filter(f => f.file === "art/tile.ts" && /authored.*next-static-image/.test(f.why)).map(f => f.line), [2, 4]);
  assert.match(result.changes["src/start/report.json"]!, /image-marker-collision/);
  assert.match(result.changes["src/start/REPORT.md"]!, /authored image query/);
  assert.doesNotMatch(result.changes["art/tile.ts"]!, /next-static-image\?next-static-image/);
});

test("flag lookaround in a Jest image mapper only when generating image ids", async () => {
  const config = String.raw`module.exports = { moduleNameMapper: {
  '^.+\\.png(?=$)': '<rootDir>/special.js',
  '^.+\\.png$': '<rootDir>/ordinary.js',
}, };`;
  for (const enabled of [true, false]) {
    const result = await runFixture(fixtureApp({ ...(enabled ? files : {}), "jest.config.cjs": config }));
    assert.equal(result.status, "succeeded", result.error);
    const flags = (result.output as { flagged: { file: string; line: number; why: string }[] }).flagged;
    assert.equal(result.changes["src/start/report.json"]!.includes("jest-image-lookaround"), enabled);
    assert.deepEqual(flags.filter(f => f.file === "jest.config.cjs" && /lookaround/.test(f.why)).map(f => f.line), enabled ? [2] : []);
  }
});
