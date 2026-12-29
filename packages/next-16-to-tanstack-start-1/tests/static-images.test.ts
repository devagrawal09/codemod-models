import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { build, createServer, type InlineConfig, type Plugin } from "vite";
import { staticImages } from "../stand-ins/static-images.ts";

// Tiny solid-color files with deliberately different widths and heights.
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEElEQVR4nGNg3twIQQxwFgBGBAdLBJz+tgAAAABJRU5ErkJggg==", "base64");
const jpeg = Buffer.from(
  "/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYa" +
  "KCgo".repeat(16) +
  "KCj/wAARCAACAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAwf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCYAyPv/9k=",
  "base64",
);
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 11 9"><rect width="11" height="9"/></svg>';
// BMP: 9×6, 24 bpp, padded to 28 bytes per row.
const bmp = Buffer.alloc(54 + 28 * 6);
bmp.write("BM");
bmp.writeUInt32LE(bmp.length, 2);
bmp.writeUInt32LE(54, 10);
bmp.writeUInt32LE(40, 14);
bmp.writeInt32LE(9, 18);
bmp.writeInt32LE(6, 22);
bmp.writeUInt16LE(1, 26);
bmp.writeUInt16LE(24, 28);
// ICO: one PNG entry.
const icoHeader = Buffer.from([0, 0, 1, 0, 1, 0, 3, 2, 0, 0, 1, 0, 24, 0, png.length, 0, 0, 0, 22, 0, 0, 0]);
const images = {
  "source.png": [png, 3, 2],
  "source.jpg": [jpeg, 4, 2],
  "source.jpeg": [jpeg, 4, 2],
  "source.gif": [Buffer.from("R0lGODlhBQADAIAAAExpcQOzgSH5BAUAAAAALAAAAAAFAAMAAAIDjI9ZADs=", "base64"), 5, 3],
  "source.svg": [Buffer.from(svg), 11, 9],
  "source.ico": [Buffer.concat([icoHeader, png]), 3, 2],
  "source.avif": [Buffer.from("AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAAA5waXRtAAAAAAABAAAAImlsb2MAAAAAREAAAQABAAAAAAD6AAEAAAAAAAAAGgAAACNpaW5mAAAAAAABAAAAFWluZmUCAAAAAAEAAGF2MDEAAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAAYAAAAEAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAAAibWRhdBIACgg4CG7CAhoNIDIMGAAAAEAArLGYMVVY", "base64"), 6, 4],
  "source.bmp": [bmp, 9, 6],
  "source.webp": [Buffer.from("UklGRjQAAABXRUJQVlA4ICgAAABwAQCdASoHAAUAAUAmJaACdAGIQAD+2fZ4P/vgT//c+f/9z5/2PAAA", "base64"), 7, 5],
} as const;

async function makeApp(context: TestContext, files: Record<string, string | Buffer>) {
  const parent = await mkdtemp(join(tmpdir(), "next-static-images-"));
  context.after(() => rm(parent, { recursive: true, force: true }));
  const root = join(parent, ".checkout", "app");
  const put = async (path: string, value: string | Buffer) => {
    const file = join(root, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, value);
  };
  for (const [path, value] of Object.entries({
    "package.json": '{"type":"module"}',
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@public/*": ["./public/*"], "@logo": ["./public/icons/public logo.png"] } } }),
    ...files,
  })) await put(path, value);
  return { root, put };
}

function config(root: string, plugins: Plugin[] = [staticImages()]): InlineConfig {
  return {
    root,
    plugins,
    configFile: false,
    logLevel: "silent",
    base: "/base/",
    cacheDir: join(root, ".vite"),
    resolve: { tsconfigPaths: true },
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { host: "127.0.0.1", port: 0, ws: false },
    build: {
      assetsInlineLimit: 0,
      modulePreload: false,
      minify: false,
      rolldownOptions: {
        input: { entry: join(root, "entry.ts") },
        preserveEntrySignatures: "strict",
        output: { entryFileNames: "[name].js" },
      },
    },
  };
}

type Image = { src: string; width: number; height: number };
type Entry = {
  modules: Image[];
  viaNamespace: Image;
  viaDynamic: () => Promise<Image>;
  publicImage: Image;
  exactAlias: Image;
  viteAlias: Image;
  linked: Image;
  controls: string[];
};

const names = Object.keys(images) as Array<keyof typeof images>;
const entry = `
${names.map((name, index) => `import img${index} from "./pics/${name}?next-static-image";`).join("\n")}
import * as ns from "./pics/source.gif?next-static-image";
import publicImage from "@public/icons/public logo.png?next-static-image";
import exactAlias from "@logo?next-static-image";
import viteAlias from "#art/icons/public logo.png?next-static-image";
import linked from "./link.png?next-static-image";
import plain from "./pics/source.png";
import raw from "./pics/source.svg?raw";
import url from "./pics/source.png?url";
import nearMiss from "./pics/source.png?next-static-imageish";
import combined from "./pics/source.svg?raw&next-static-image";
import fragment from "./pics/source.png?next-static-image#control";
import css from "./style.css?inline";
export const modules = [${names.map((_, index) => `img${index}`).join(", ")}];
export const viaNamespace = ns.default;
export const viaDynamic = async () => (await import("./pics/source.webp?next-static-image")).default;
export { publicImage, exactAlias, viteAlias, linked };
export const controls = [plain, raw, url, nearMiss, combined, fragment, css];
`;

async function positives(app: Entry, bytesAt: (url: string) => Promise<Buffer>) {
  for (const [index, name] of names.entries()) {
    const [bytes, width, height] = images[name];
    const image = app.modules[index];
    assert.deepEqual(image, { src: image.src, width, height }, name);
    assert.match(image.src, /^\/base\//);
    assert.deepEqual(await bytesAt(image.src), bytes, name);
  }
  assert.deepEqual(app.viaNamespace, app.modules[names.indexOf("source.gif")]);
  assert.deepEqual(await app.viaDynamic(), app.modules[names.indexOf("source.webp")]);
  assert.deepEqual(app.publicImage, { src: "/base/icons/public%20logo.png", width: 3, height: 2 });
  assert.deepEqual(app.exactAlias, app.publicImage);
  assert.deepEqual(app.viteAlias, app.publicImage);
  assert.deepEqual(app.linked, app.modules[0]);
  assert.deepEqual(await bytesAt(app.publicImage.src), png);
  const [plain, raw, url, nearMiss, combined, fragment, css] = app.controls;
  assert.equal(plain, app.modules[0].src);
  assert.equal(raw, svg);
  assert.equal(url, plain);
  assert.match(nearMiss, /\?next-static-imageish$/);
  assert.equal(combined, svg);
  assert.match(fragment, /\?next-static-image#control$/);
  assert.match(css, /background:\s*url\([^)]*\.png\?next-static-image["']?\)/);
}

test("stock Vite returns a URL instead of Next's static image object", async (context) => {
  const { root } = await makeApp(context, {
    "source.png": png,
    "entry.ts": 'export { default } from "./source.png?next-static-image";',
  });
  const server = await createServer(config(root, []));
  try {
    const loaded = await server.ssrLoadModule("/entry.ts");
    assert.equal(typeof loaded.default, "string");
    assert.equal(loaded.default.width, undefined);
  } finally {
    await server.close();
  }
});

test("real Vite dev and build return image objects while leaving native asset and CSS imports alone", async (context) => {
  const { root } = await makeApp(context, {
    ...Object.fromEntries(names.map(name => [`pics/${name}`, images[name][0]])),
    "public/icons/public logo.png": png,
    // A selected public image must not resolve to this root-level namesake.
    "icons/public logo.png": svg,
    "entry.ts": entry,
    "style.css": ".icon { background: url('./pics/source.png?next-static-image'); }",
  });
  await symlink(join("pics", "source.png"), join(root, "link.png"), "file");
  const options = config(root);
  options.resolve = { ...options.resolve, alias: [{ find: /^#art\/(.*)$/, replacement: `${join(root, "public")}/$1` }] };
  const server = await createServer(options);
  try {
    await server.listen();
    const origin = server.resolvedUrls?.local[0];
    assert.ok(origin);
    const request = async (url: string) => {
      const response = await fetch(new URL(url, origin));
      assert.equal(response.status, 200, url);
      return response;
    };
    // Ask the client pipeline too: the virtual import is served as JS, linking
    // to a real Vite ?url module (not raw image bytes or a server-only shim).
    const code = await (await request("/base/entry.ts")).text();
    const virtual = /"([^"]*next-to-start:static-image:[^"]+)"/.exec(code)?.[1];
    assert.ok(virtual, code);
    const objectModule = await (await request(virtual)).text();
    assert.match(objectModule, /export default \{ src, width: 3, height: 2 \}/);
    const asset = /import src from "([^"]+)"/.exec(objectModule)?.[1];
    assert.ok(asset && new URL(asset, origin).searchParams.has("url"), objectModule);
    assert.match(await (await request(asset)).text(), /export default "\/base\/pics\/source\.png"/);
    const publicModule = /import publicImage from "([^"]+)"/.exec(code)?.[1];
    assert.ok(publicModule, code);
    const publicCode = await (await request(publicModule)).text();
    const publicAsset = /import src from "([^"]+)"/.exec(publicCode)?.[1];
    assert.ok(publicAsset, publicCode);
    assert.match(await (await request(publicAsset)).text(), /export default "\/base\/icons\/public%20logo\.png"/);
    await positives(await server.ssrLoadModule("/entry.ts") as Entry, async url => Buffer.from(await (await request(url)).arrayBuffer()));
  } finally {
    await server.close();
  }

  await build(options);
  const dist = join(root, "dist");
  const loaded = await import(pathToFileURL(join(dist, "entry.js")).href) as Entry;
  assert.match(loaded.modules[0].src, /^\/base\/assets\/source-[\w-]+\.png$/);
  assert.ok((await readdir(join(dist, "assets"))).some(file => file.endsWith(".png")));
  await positives(loaded, url => readFile(join(dist, decodeURIComponent(url.slice("/base/".length)))));

  await build({ ...options, build: { ...options.build, ssr: true, outDir: "server-dist" } });
  const serverEntry = await import(pathToFileURL(join(root, "server-dist/entry.js")).href) as Entry;
  await positives(serverEntry, url => readFile(join(dist, decodeURIComponent(url.slice("/base/".length)))));
});

test("marked unsupported file forms are refused rather than guessing or reading outside the app", async (context) => {
  const { root, put } = await makeApp(context, {
    "source.png": png,
    "wrong.png": svg,
    "invalid.png": "not an image",
    "source.tiff": png,
    "no-size.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>',
    ".hidden/a.png": png,
    "node_modules/fixture/a.png": png,
    "folder.png/index.ts": "export default 'this is not an image';",
    "shadow.png": png,
    "public/shadow.png": svg,
    "../outside.png": png,
    "../outside-dir/a.png": png,
  });
  // Both direct and tsconfig-aliased links must be checked after resolving.
  await put("tsconfig.json", JSON.stringify({ compilerOptions: { paths: {
    "@escape": ["./outside-dir/a.png"],
    "@hidden": ["./.hidden/link.png"],
    "@package": ["./node_modules/fixture/link.png"],
    "@query": ["./source.png?raw"],
  } } }));
  await symlink(join(root, "../outside.png"), join(root, "outside.png"), "file");
  await symlink(join(root, "../outside-dir"), join(root, "outside-dir"), "junction");
  await symlink(join(root, ".hidden/a.png"), join(root, "hidden-target.png"), "file");
  await symlink(join(root, "node_modules/fixture/a.png"), join(root, "package-target.png"), "file");
  await symlink(join(root, "source.png"), join(root, ".hidden/link.png"), "file");
  await symlink(join(root, "source.png"), join(root, "node_modules/fixture/link.png"), "file");
  await symlink(join(root, ".hidden/link.png"), join(root, "through-hidden.png"), "file");
  await symlink(join(root, "node_modules/fixture/link.png"), join(root, "through-package.png"), "file");
  await symlink(join(root, "source.png"), join(root, "../outside-dir/back.png"), "file");
  await symlink(join(root, "../outside-dir/back.png"), join(root, "through-outside.png"), "file");

  const cases = [
    // An extension alone is not sufficient: malformed or mismatched bytes,
    // files with no intrinsic size, unhandled types, and directories fail.
    ["./wrong.png", /do not match the extension/],
    ["./invalid.png", /could not read image dimensions/],
    ["./no-size.svg", /could not read image dimensions|have no intrinsic dimensions/],
    ["./source.tiff", /unsupported image extension/],
    ["./folder.png", /no local file resolved|expected a regular image file/],
    ["./missing.png", /no local file resolved/],
    // Reject symlinks and aliases that traverse restricted paths, even when
    // an intermediate link eventually lands back on an otherwise valid file.
    ["./outside.png", /the real file must be an image.*inside the app/],
    ["@escape", /the real file must be an image.*inside the app/],
    ["../outside.png", /the file must be inside the app/],
    ["./hidden-target.png", /outside hidden directories/],
    ["./package-target.png", /outside hidden directories and node_modules/],
    ["./through-hidden.png", /outside hidden directories/],
    ["./through-package.png", /outside hidden directories and node_modules/],
    ["./through-outside.png", /the real file must be an image.*inside the app/],
    ["@hidden", /outside hidden directories/],
    ["@package", /outside hidden directories and node_modules/],
    ["@query", /no local file resolved|the file must be inside the app/],
    ["./.hidden/a.png", /unqualified local image module/],
    ["./%2e%2e/outside.png", /unqualified local image module/],
    ["./shadow.png", /a different public file shadows the Vite asset URL/],
  ] as const;
  for (const [index, [path]] of cases.entries()) {
    await put(`reject-${index}.ts`, `export { default } from ${JSON.stringify(`${path}?next-static-image`)};`);
  }
  const server = await createServer(config(root));
  try {
    for (const [index, [path, expected]] of cases.entries()) {
      await assert.rejects(server.ssrLoadModule(`/reject-${index}.ts`), expected, path);
    }
  } finally {
    await server.close();
  }
  await put("entry.ts", 'export { default } from "./outside.png?next-static-image";');
  await assert.rejects(build(config(root)), /the real file must be an image.*inside the app/);
});

test("a public SVG stays a served URL in dev, even when it is small enough to inline", async context => {
  const { root } = await makeApp(context, {
    "public/shapes/spot.svg": svg,
    "entry.ts": 'export { default } from "./public/shapes/spot.svg?next-static-image";',
  });
  const options = config(root);
  delete options.build!.assetsInlineLimit;
  const server = await createServer(options);
  try {
    await server.listen();
    const image = (await server.ssrLoadModule("/entry.ts")).default;
    assert.equal(image.width, 11);
    const url = new URL(image.src, server.resolvedUrls!.local[0]);
    assert.equal(url.pathname, "/base/shapes/spot.svg");
    assert.equal(await (await fetch(url)).text(), svg);
    const updated = svg.replace("11 9", "21 9");
    await writeFile(join(root, "public/shapes/spot.svg"), updated);
    assert.equal(await (await fetch(url)).text(), updated);
  } finally {
    await server.close();
  }
});

test("the build adapter loads image-size only when inspecting an asset", async () => {
  const source = await readFile(new URL("../stand-ins/static-images.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /from "image-size"/);
  assert.match(source, /async load\(id\)[\s\S]*await import\("image-size"\)/);
});
