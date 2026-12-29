import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { build, type Plugin } from "vite";
import { fixtureApp, manifest, PAGE, runFixture } from "./harness.ts";

const explicit = { icons: { icon: { url: "/manual.png", sizes: "7x9", type: "image/png" } } };
const paths = {
  "app/icon.png": "binary icon",
  "app/icon1.svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"/>',
  "app/icon2.png": "another binary icon",
  "app/apple-icon.png": "binary touch icon",
  "app/favicon.ico": "binary favicon",
  "app/icon3.png": "malformed image",
  "app/icon4.webp": "not a Next icon convention",
  "app/icon5.png": "extension mismatch",
  "app/icon6.png": "external symlink",
  "app/icon7.ico": "multiple image entries",
  "app/%2Foutside/icon.png": "URL-sensitive segment",
  "app/[slug]/icon.png": "not a proved static route",
  "app/[slug]/page.tsx": PAGE,
  "app/made/page.tsx": PAGE,
  "app/made/icon.ts": `export default function Image() { return new Response(); }`,
  "app/explicit/page.tsx": `export const metadata = ${JSON.stringify(explicit)}; ${PAGE}`,
};

test("an existing image-size 0.6.3 does not wire the incompatible icon reader", async () => {
  const pkg = JSON.parse(manifest());
  pkg.dependencies["image-size"] = "0.6.3";
  const run = await runFixture(fixtureApp({
    "package.json": JSON.stringify(pkg),
    "app/page.tsx": `import badge from "../badge.png"; export default function Page() { return <p>{badge.width}</p>; }`,
    "badge.png": "an ordinary static import",
    "app/icon.png": paths["app/icon.png"],
    "app/icon1.svg": paths["app/icon1.svg"],
    "app/favicon.ico": paths["app/favicon.ico"],
  }));
  assert.equal(run.status, "succeeded", run.error ?? undefined);
  assert.doesNotMatch(run.changes["vite.config.ts"]!, /conventionIconDimensions|staticImages\b/);
  assert.equal(run.changes["src/start/convention-icon-sizes-build.ts"], undefined);
  assert.equal(run.changes["src/start/convention-icon-sizes.ts"], undefined);
  assert.equal(run.changes["app/page.tsx"], undefined, "ordinary imports stay unmarked too");
  const rewritten = JSON.parse(run.changes["package.json"]!);
  assert.equal(rewritten.dependencies["image-size"], "0.6.3");
  assert.equal(rewritten.devDependencies["image-size"], undefined);
  const root = run.changes["src/routes/__root.tsx"]!;
  assert.match(root, /icon\.png[^}]+type: "image\/png"/);
  assert.match(root, /icon1\.svg[^}]+sizes: "any"/);
  assert.match(root, /\/favicon\.ico/);
  assert.doesNotMatch(root, /conventionIconSizes/);
  const flags = (run.output as { flagged: { file: string; why: string }[] }).flagged;
  for (const file of ["app/icon.png", "app/favicon.ico"])
    assert.ok(flags.some(flag => flag.file === file && /dependencies.*image-size.*0\.6\.3.*2\.4\.0/.test(flag.why)), JSON.stringify(flags));
});

for (const [version, supported] of [["2.4.0", true], ["^2.4.0", false]] as const) {
  test(`authored image-size ${version}: ${supported ? "both readers can use the exact pin" : "a range is not a proof"}`, async () => {
    const run = await runFixture(fixtureApp({
      "package.json": manifest({ devDependencies: { "image-size": version } }),
      "app/icon.png": paths["app/icon.png"],
      "art/badge.png": "an ordinary static import",
      "art/entry.ts": `export { default } from "./badge.png";`,
    }));
    assert.equal(run.status, "succeeded", run.error ?? undefined);
    const config = run.changes["vite.config.ts"]!;
    const root = run.changes["src/routes/__root.tsx"]!;
    const rewritten = JSON.parse(run.changes["package.json"]!);
    assert.equal(rewritten.devDependencies["image-size"], version);
    assert.equal(rewritten.dependencies["image-size"], undefined);
    assert.equal(config.includes("conventionIconDimensions("), supported);
    assert.equal(config.includes("staticImages()"), supported);
    assert.equal(root.includes("...conventionIconSizes"), supported);
    assert.equal(run.changes["art/entry.ts"]?.includes("?next-static-image") ?? false, supported);
    if (!supported) {
      const flags = (run.output as { flagged: { file: string; why: string }[] }).flagged;
      assert.ok(flags.some(flag => flag.file === "app/icon.png" &&
        /devDependencies.*image-size.*\^2\.4\.0.*only proved with image-size 2\.4\.0/.test(flag.why)), JSON.stringify(flags));
    }
  });
}

test("an optional image-size override is not proved by a supported runtime pin", async () => {
  const pkg = JSON.parse(manifest({ optionalDependencies: { "image-size": "0.6.3" } }));
  pkg.dependencies["image-size"] = "2.4.0";
  const run = await runFixture(fixtureApp({
    "package.json": JSON.stringify(pkg),
    "app/icon.png": paths["app/icon.png"],
  }));
  assert.equal(run.status, "succeeded", run.error ?? undefined);
  assert.doesNotMatch(run.changes["vite.config.ts"]!, /conventionIconDimensions/);
  const rewritten = JSON.parse(run.changes["package.json"]!);
  assert.equal(rewritten.dependencies["image-size"], "2.4.0");
  assert.equal(rewritten.optionalDependencies["image-size"], "0.6.3");
  assert.match(JSON.stringify(run.output), /optionalDependencies.*0\.6\.3/);
});

test("Vite emits only proved dimensions for migrated static convention icons", async (t) => {
  const run = await runFixture(fixtureApp(paths));
  assert.equal(run.status, "succeeded", run.error ?? undefined);
  const config = run.changes["vite.config.ts"]!;
  for (const file of ["app/icon.png", "app/icon2.png", "app/apple-icon.png", "app/favicon.ico", "app/icon3.png"]) {
    assert.ok(config.includes(JSON.stringify(file)), `${file} is in the build allowlist`);
  }
  for (const file of ["app/icon1.svg", "app/icon4.webp", "app/[slug]/icon.png", "app/made/icon.ts", "app/%2Foutside/icon.png"]) {
    assert.ok(!config.includes(JSON.stringify(file)), `${file} is not read for raster dimensions`);
  }
  const root = run.changes["src/routes/__root.tsx"]!;
  assert.match(root, /icon1\.svg[^}]+type: "image\/svg\+xml", sizes: "any"/);
  assert.match(root, /icon\.png[^}]+type: "image\/png"/);
  assert.match(root, /apple-icon\.png[^}]+type: "image\/png"/);
  assert.doesNotMatch(root, /(?:icon|favicon)\.(?:png|ico)\?[^"]*"/, "head modules must not import binary images");
  const output = run.output as { flagged: { file: string; why: string }[] };
  assert.ok(output.flagged.some(({ file, why }) => file === "app/[slug]/icon.png" && /manual route and head tag/.test(why)));
  assert.ok(output.flagged.some(({ file, why }) => file === "app/icon3.png" && /intrinsic sizes/.test(why)));
  assert.ok(output.flagged.some(({ file, why }) => file === "app/%2Foutside/icon.png" && /safe static image URL/.test(why)));
  const manifest = JSON.parse(run.changes["package.json"]!);
  assert.equal(manifest.devDependencies["image-size"], "2.4.0");
  assert.equal(manifest.dependencies["image-size"], undefined);

  // Use actual PNG/ICO bytes at build time, never through the workflow's UTF-8 file reader.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACAAAAAYCAIAAAAUMWhjAAAAJElEQVR4nGMQVDKmKWIYtWDUglELRi0YtWDUglELRi0YGhYAAEyZMhBKJAjFAAAAAElFTkSuQmCC", "base64");
  const ico = Buffer.from("AAABAAEAEBAAAAEAIABSAAAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAQAAAAEAgGAAAAH/P/YQAAABlJREFUeJxjEFQy/k8JZhg1YNSAUQOGiwEA6O1lEF/YYewAAAAASUVORK5CYII=", "base64");
  // Turbopack picks the 32x32 entry; webpack reports the first (16x16).
  const multiIco = Buffer.from("AAABAAIAEBAAAAEAIABSAAAAJgAAACAgAAABACAAaQAAAHgAAACJUE5HDQoaCgAAAA1JSERSAAAAEAAAABAIBgAAAB/z/2EAAAAZSURBVHicYxBUMv5PCWYYNWDUgFEDhosBAOjtZRBf2GHsAAAAAElFTkSuQmCCiVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMElEQVR4nO3OIQEAAAgDMCpQgQr0zwYxbibmVz17SSUgICAgICAgICAgICAgIJAOPDyKlEz5bFe8AAAAAElFTkSuQmCC", "base64");
  const parent = await mkdtemp(join(tmpdir(), "convention-icons-"));
  t.after(() => rm(parent, { recursive: true, force: true }));
  const dir = join(parent, "app");
  const put = async (path: string, data: string | Buffer) => {
    const file = join(dir, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  };
  const support = "src/start";
  const pluginPath = `${support}/convention-icon-sizes-build.ts`;
  for (const name of [pluginPath, `${support}/convention-icon-sizes.ts`, `${support}/metadata.ts`, `${support}/metadata-fields.ts`])
    await put(name, run.changes[name]!);
  await put("app/icon.png", png);
  await put("app/icon2.png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABMAAAANCAIAAADE7sJwAAAAFklEQVR4nGMQVDImDzGM6hzVOQR1AgDYrmJrLKVc3gAAAABJRU5ErkJggg==", "base64"));
  await put("app/apple-icon.png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACgAAAAcCAIAAACcd2qBAAAALElEQVR4nO3NQQkAAAgEsKtgBSvYv5sxRBjsv1TPiYjFYrFYLBaLxWLxn3gBEQO+UFUwdmQAAAAASUVORK5CYII=", "base64"));
  await put("app/favicon.ico", ico);
  await put("app/icon3.png", png.subarray(0, 24)); // valid-looking IHDR dimensions, but no image data
  await put("app/icon5.png", ico);
  await put("app/icon7.ico", multiIco);
  await writeFile(join(parent, "external.png"), png);
  await symlink(join(parent, "external.png"), join(dir, "app/icon6.png"), "file");
  // Run the plugin and the generated root's actual descriptor expression
  // through Vite. The rest of the application needs no runtime dependencies here.
  const allowlist = /conventionIconDimensions\(fileURLToPath\(new URL\("\.", import\.meta\.url\)\), (\[[^\n]*\])\)/.exec(config)?.[1];
  const fileImages = /head: metadataToHead\(undefined, undefined, (.+)\)/.exec(root)?.[1];
  assert.ok(allowlist);
  assert.ok(fileImages);
  const pluginUrl = pathToFileURL(join(dir, pluginPath));
  // Link the two build-only packages just as an installed migrated app would.
  await mkdir(join(dir, "node_modules"));
  for (const [name, path] of [
    ["image-size", new URL("../../", import.meta.resolve("image-size"))],
    ["vite", new URL(".", import.meta.resolve("vite/package.json"))],
  ] as const) {
    await symlink(path, join(dir, "node_modules", name), "junction");
  }
  await put("entry.ts", `
    import { conventionIconSizes } from "./src/start/convention-icon-sizes";
    import { metadataToHead, routeHead } from "./src/start/metadata";
    export const root = metadataToHead(undefined, undefined, ${fileImages});
    const leaf = metadataToHead(${JSON.stringify(explicit)});
    const matches = [{ id: "root", loaderData: { head: root } }, { id: "leaf", loaderData: { head: leaf } }];
    export const explicit = matches.flatMap(match => routeHead(match.loaderData.head, { matches, match }).links);
  `);
  const { conventionIconDimensions } = await import(pluginUrl.href) as {
    conventionIconDimensions: (appDir: string, icons: { file: string; url: string }[]) => Plugin;
  };
  const warnings: string[] = [];
  const result = await build({
    configFile: false,
    root: dir,
    base: "/mount/",
    logLevel: "silent",
    plugins: [conventionIconDimensions(dir, JSON.parse(allowlist))],
    build: {
      write: false,
      lib: { entry: join(dir, "entry.ts"), formats: ["es"], fileName: "entry" },
      rolldownOptions: { onLog: (level, log, handler) => level === "warn" ? warnings.push(log.message) : handler(level, log) },
    },
  });
  const bundles = Array.isArray(result) ? result : [result];
  const bundle = bundles[0];
  assert.ok(bundle && "output" in bundle);
  const chunk = bundle.output.find(output => output.type === "chunk");
  assert.ok(chunk);
  assert.doesNotMatch(chunk.code, /node:fs|image-size|iVBOR|AAABAAEAEBA/, "only dimensions, not binary bytes or readers, reach the browser");
  const observed = await import(`data:text/javascript;base64,${Buffer.from(chunk.code).toString("base64")}`);
  const favicon = { rel: "icon", href: "/mount/favicon.ico", type: "image/x-icon", sizes: "16x16" };
  // Next 16.2 Turbopack dev writes these rel/type/sizes after stripping its href fingerprints.
  assert.deepEqual(observed.root.links, [
    favicon,
    { rel: "icon", href: "/mount/icon.png", type: "image/png", sizes: "32x24" },
    { rel: "icon", href: "/mount/icon1.svg", type: "image/svg+xml", sizes: "any" },
    { rel: "icon", href: "/mount/icon2.png", type: "image/png", sizes: "19x13" },
    { rel: "icon", href: "/mount/icon3.png", type: "image/png" },
    { rel: "icon", href: "/mount/icon5.png", type: "image/png" },
    { rel: "icon", href: "/mount/icon6.png", type: "image/png" },
    { rel: "icon", href: "/mount/icon7.ico", type: "image/x-icon" },
    { rel: "apple-touch-icon", href: "/mount/apple-icon.png", type: "image/png", sizes: "40x28" },
  ]);
  assert.deepEqual(observed.explicit, [favicon, { rel: "icon", href: "/manual.png", type: "image/png", sizes: "7x9" }]);
  for (const path of ["app/icon3.png", "app/icon5.png", "app/icon6.png", "app/icon7.ico"])
    assert.ok(warnings.some(warning => warning.includes(`${path}:`) && warning.includes("lacks intrinsic sizes")), JSON.stringify(warnings));
});

test("vector and unproved conventions do not install a dimension reader", async () => {
  const run = await runFixture(fixtureApp({
    "app/icon.svg": paths["app/icon1.svg"],
    "app/icon.webp": paths["app/icon4.webp"],
    "app/[slug]/icon.png": paths["app/[slug]/icon.png"],
    "app/made/icon.ts": paths["app/made/icon.ts"],
    "app/made/page.tsx": PAGE,
  }));
  assert.equal(run.status, "succeeded", run.error ?? undefined);
  const root = run.changes["src/routes/__root.tsx"]!;
  assert.match(root, /icon\.svg[^}]+type: "image\/svg\+xml", sizes: "any"/);
  assert.doesNotMatch(root, /conventionIconSizes|icon\.webp/);
  const made = run.changes["src/routes/made/index.tsx"]!;
  assert.match(made, /icon: "\/made\/icon"/);
  assert.doesNotMatch(made, /conventionIconSizes|sizes:|type: "image/);
  assert.doesNotMatch(run.changes["vite.config.ts"]!, /conventionIconDimensions/);
  assert.equal(JSON.parse(run.changes["package.json"]!).devDependencies["image-size"], undefined);
});
