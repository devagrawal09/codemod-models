import assert from "node:assert/strict";
import { test } from "node:test";
import { app, inStep } from "./harness.ts";

function facts(text: string, file = "src/images.ts") {
  return inStep(({ file }) => {
    const { imports, unknowns } = next().findStaticImageModules(parseFile(file).root());
    return {
      imports: imports.map(({ file, specifier, literal, form, extension }) => ({
        file, specifier, text: literal.text(), index: literal.range().start.index, form, extension,
      })),
      unknowns: unknowns.map(({ kind, file, line, specifier }) => ({ kind, file, line, specifier: specifier ?? null })),
    };
  }, app({ [file]: text }), { file });
}

test("a static image module request doesn't depend on how that image is consumed", async () => {
  const file = "src/images.ts";
  const text = `// ☀️ positions are byte offsets
import icon from "./amber/status.png";
import { default as button } from "./teal/status.png";
import * as cover from "@/img/cover.JPG";
import "asset-package/image.jpeg";
import type from "#icons/type.gif";
import fallback, { type T } from "./fallback.webp";
export { default as img } from "./exported.avif";
export * as icons from "./icons.ico";
export * from "./legacy.bmp";
declare function consume(x: unknown): void;
consume({ a: [icon, button, fallback, cover.default, type] });
const deferred = () => import(\`./vector.svg\`);
`;
  const result = await facts(text, file);
  const expected = [
    ["./amber/status.png", "import-default", "png"], ["./teal/status.png", "import-default", "png"],
    ["@/img/cover.JPG", "import-namespace", "jpg"], ["asset-package/image.jpeg", "import-side-effect", "jpeg"],
    ["#icons/type.gif", "import-default", "gif"], ["./fallback.webp", "import-default", "webp"],
    ["./exported.avif", "export-default", "avif"], ["./icons.ico", "export-namespace", "ico"],
    ["./legacy.bmp", "export-star", "bmp"], ["./vector.svg", "dynamic-import", "svg"],
  ];
  assert.deepEqual(result.unknowns, []);
  assert.deepEqual(result.imports.map(ref => [ref.specifier, ref.form, ref.extension]), expected);
  const bytes = Buffer.from(text);
  assert.ok(result.imports.every(ref => ref.file === file &&
    bytes.subarray(ref.index, ref.index + Buffer.byteLength(ref.text)).toString() === ref.text));
});

test("type-only requests, image URLs and lookalike expressions don't acquire the image loader", async () => {
  const text = `import url from "./link.png?url";
import raw from "./logo.svg?raw";
import hashed from "./logo.svg#id";
import "./vector.svg?component";
import type /* gap */ T from "./a.png";
import { type /* gap */ X } from "./b.png";
export type { default as Y } from "./c.png";
type Query = typeof import("./t.png");
type Direct = import("./t.png").default;
const assertion = {} as import("./t.png").default;
foo<Promise<typeof import("./t.png")>>();
const source = new URL("./a.png", import.meta.url);
const shifted = import("./link.png?url");
const elsewhere = { import: (path: string) => path };
elsewhere.import("./a.png");
interface StaticImageData { src: string; width: number; height: number }
const icons = [{ image: url }] satisfies { image: string }[];
`;
  assert.deepEqual(await facts(text), { imports: [], unknowns: [] });
  assert.deepEqual(await facts(`import a from "./real.png";`, "src/images.d.ts"), { imports: [], unknowns: [] });
});

test("returns an unknown rather than a rewrite site for recognizable unsupported image requests", async () => {
  const text = `import { width } from "./named.png";
import A from "./attr.png" with { type: "image" };
import B = require("./types-cjs.png");
const c = require("./cjs.png");
const d = import(\`./\${filename}.png\`);
const e = import(/* webpackIgnore: true */ "./ignored.png");
const f = import("./options.png", { with: { type: "image" } });
import g from "https://example.test/remote.png";
import h from "loader!./local.png";
foo<import("./ambiguous.png").default>(1);
const unrelated = import("./other");
const raw = import(\`./\${filename}.svg?raw\`);
`;
  const { imports, unknowns } = await facts(text);
  assert.deepEqual(imports, []);
  assert.deepEqual(unknowns.map(ref => [ref.kind, ref.line, ref.specifier]), [
    ["unknown", 1, "./named.png"], ["unknown", 2, "./attr.png"], ["unknown", 3, "./types-cjs.png"],
    ["unknown", 4, "./cjs.png"], ["unknown", 5, null], ["unknown", 6, "./ignored.png"],
    ["unknown", 7, "./options.png"], ["unknown", 8, "https://example.test/remote.png"],
    ["unknown", 9, "loader!./local.png"],
    ["unknown", 10, "./ambiguous.png"],
  ]);
});

test("the default image loader needs a readable config without build hooks or disabling options", async () => {
  for (const [config, expected] of [
    ["export default {}", true],
    ["const settings = { images: { unoptimized: true } }; export default settings;", true],
    ["module.exports = { images: { disableStaticImages: false } }", true],
    ["export default { images: { disableStaticImages: true } }", false],
    ["export default { images: { ...unknownOptions } }", false],
    ["export default { images: settings }", false],
    ["export default { webpack(config) { return config; } }", false],
    ["const config = {}; config.images = {disableStaticImages:true}; export default config;", false],
    ["export default { turbopack: { rules: {} } }", false],
  ] as const) {
    const stock = await inStep(() => next().stockImageLoader(next().getAppRouterApp()),
      app({ "next.config.js": config, "app/page.tsx": "export default function Home(){ return null }" }));
    assert.equal(stock, expected, config);
  }
});
