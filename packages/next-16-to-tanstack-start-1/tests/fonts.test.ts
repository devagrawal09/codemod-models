import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { MigrationReport } from "@codemod-models/migration-report";
import { fixtureApp, manifest, migrate, outputOf, runFixture } from "./harness.ts";
import type { FontOptions, NextFont } from "../stand-ins/next/font.ts";

const kebabCase = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const moduleUrl = (text: string) => `data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(text)).toString("base64")}`;

async function emittedFonts(out: Awaited<ReturnType<typeof migrate>>) {
  const at = "src/start/next/";
  const font = moduleUrl(out[`${at}font.ts`]!);
  const runtime = await import(font) as typeof import("../stand-ins/next/font.ts");
  const google = await import(moduleUrl(out[`${at}font-google.ts`]!.replace('"./font"', JSON.stringify(font)))) as
    Record<string, (options?: FontOptions) => NextFont>;
  return { ...runtime, google, css: out[`${at}fonts.css`]! };
}

const withGeist = (range: string) => manifest({ dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7", geist: range } });

const layoutWith = (fonts: string, body: string) => `${fonts}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body ${body}>{children}</body>
    </html>
  );
}
`;

test("a next/font/google font's class and variable are declared in fonts.css", async () => {
  const out = await migrate({
    "app/layout.tsx": layoutWith(`import { Inter } from "next/font/google";\nconst inter = Inter({ subsets: ["latin"], variable: "--font-inter" });`, "className={inter.variable}"),
  });
  assert.match(out["src/start/next/fonts.css"]!, /\.[a-z][a-z0-9-]+ \{\n  --font-inter: Inter, system-ui, sans-serif;\n\}/);
  assert.match(out["src/start/next/fonts.css"]!, /\.[a-z][a-z0-9-]+ \{\n  font-family: Inter, system-ui, sans-serif;\n\}/);
});

test("synthetic Google fonts emit kebab-case selectors and matching runtime class, style and variable", async () => {
  const page = `import { titleFont, codeFont } from "./fonts";
export default function Page() {
  return <><p className={titleFont.className} style={titleFont.style}>Title</p>
    <p className={codeFont.className} style={codeFont.style}>Code</p>
    <p className="font-title generated-font-a-b">Unrelated authored classes</p></>;
}`;
  const out = await migrate({
    "app/layout.tsx": layoutWith(`import { titleFont, codeFont } from "./fonts";\nimport "./site.css";`, "className={\`\${titleFont.variable} \${codeFont.variable}\`}"),
    "app/fonts.ts": `import { DM_Sans, IBM_Plex_Mono } from "next/font/google";
export const titleFont = DM_Sans({ subsets: ["latin"], variable: "--font-title" });
export const codeFont = IBM_Plex_Mono({ subsets: ["latin"], weight: "400", variable: "--font-code" });`,
    "app/site.css": ".font-title { color: rebeccapurple; }\n.generated-font-a-b { text-decoration: underline; }",
    "app/page.tsx": page,
  });
  const { google, css } = await emittedFonts(out);
  const title = google.DM_Sans!({ subsets: ["latin"], variable: "--font-title" });
  const code = google.IBM_Plex_Mono!({ subsets: ["latin"], weight: "400", variable: "--font-code" });
  const tokens = [title.className, title.variable, code.className, code.variable];
  assert.equal(new Set(tokens).size, 4);
  assert.deepEqual([...css.matchAll(/^\.([^ ]+) \{/gm)].map(match => match[1]), tokens);
  for (const token of tokens) assert.match(token, kebabCase);
  assert.deepEqual(title.style, { fontFamily: '"DM Sans", system-ui, sans-serif' });
  assert.deepEqual(code.style, { fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontWeight: 400 });
  assert.ok(css.includes(`.${title.variable} {\n  --font-title: ${title.style.fontFamily};\n}`));
  assert.ok(css.includes(`.${code.className} {\n  font-family: ${code.style.fontFamily};\n  font-weight: 400;\n}`));
  assert.ok(css.includes(`.${code.variable} {\n  --font-code: ${code.style.fontFamily};\n}`));
  assert.match(out["app/page.tsx"] ?? page, /className="font-title generated-font-a-b"/);
  assert.equal(out["app/site.css"], undefined);
});

test("synthetic similar local names and repeated Google calls cannot overwrite different declarations", async () => {
  const out = await migrate({
    "app/one.ts": `import { Inter as Load } from "next/font/google";
export const bodyFont = Load({ weight: "400", variable: "--body", fallback: ["Georgia"] });`,
    "app/two.ts": `import { Inter } from "next/font/google";
export const bodyFont = Inter({ weight: "400", variable: "--body", fallback: ["serif"] });`,
    "app/local.ts": `import load from "next/font/local";
export const uiFont = load({ src: "./A_B.woff2", variable: "--ui", style: "italic" });
export const ui_font = load({ src: "./A-B.woff2", variable: "--ui", style: "italic" });`,
    "app/A_B.woff2": "font",
    "app/A-B.woff2": "font",
  });
  const { google, localFont, nextFont, css } = await emittedFonts(out);
  const named = ["A_B", "A-B", "A B", "A.B", "A/B", "A\\B", "A:B", "A#B", "A[B]", "A+B", "A(B)", "A% B", "Éclair", "", "9patch"];
  const names = named.flatMap(family => {
    const { className, variable } = nextFont(family, { variable: "--probe" });
    return [className, variable];
  });
  assert.equal(new Set(names).size, names.length);
  for (const token of names) assert.match(token, kebabCase);
  const fonts = [
    ...["Georgia", "serif"].map(family => google.Inter!({ weight: "400", variable: "--body", fallback: [family] })),
    ...["./A_B.woff2", "./A-B.woff2"].map(src => localFont({ src, variable: "--ui", style: "italic" })),
  ];
  assert.equal(new Set(fonts.flatMap(font => [font.className, font.variable])).size, 8);
  for (const [i, font] of fonts.entries()) {
    assert.ok(css.includes(`.${font.className} {\n  font-family: ${font.style.fontFamily};\n  ${i < 2 ? "font-weight: 400" : "font-style: italic"};\n}`));
    assert.ok(css.includes(`.${font.variable} {\n  ${i < 2 ? "--body" : "--ui"}: ${font.style.fontFamily};\n}`));
  }
});

test("synthetic authored font class collisions move both CSS and runtime to a free namespace", async () => {
  const files = {
    "app/layout.tsx": layoutWith(`import "./site.css";\nimport { Inter } from "next/font/google";\nconst inter = Inter({ variable: "--body" });`, "className={\`\${inter.className} \${inter.variable}\`}"),
  };
  const options = { variable: "--body" };
  const initial = (await emittedFonts(await migrate(files))).google.Inter!(options);
  const site = '@import "../shared/more.css";';
  const more = `.control, .${initial.className.replace("-", "\\2d ")}:hover { color: red; }`;
  const fixtures = { ...files, "app/site.css": site, "shared/more.css": more };
  const out = await migrate(fixtures);
  const moved = await emittedFonts(out);
  const font = moved.google.Inter!(options);
  assert.notEqual(font.className, initial.className);
  assert.notEqual(font.variable, initial.variable);
  assert.ok(moved.css.includes(`.${font.className} {\n  font-family: ${font.style.fontFamily};\n}`));
  assert.ok(moved.css.includes(`.${font.variable} {\n  --body: ${font.style.fontFamily};\n}`));
  assert.equal(out["shared/more.css"], undefined);
  assert.equal(out["app/site.css"], undefined);
  const withBoth = {
    ...fixtures,
    "app/page.tsx": `export default function Page() { return <p className="${font.className}">Authored</p>; }`,
  };
  const retry = await migrate(withBoth);
  const final = await emittedFonts(retry);
  assert.ok(![initial.className, font.className].includes(final.google.Inter!(options).className));
  const rerun = await runFixture(Object.fromEntries(Object.entries({ ...fixtureApp(withBoth), ...retry }).filter(([, text]) => text !== null)) as Record<string, string>);
  assert.equal(rerun.status, "succeeded");
  assert.deepEqual((rerun.output as { alreadyMigrated: string[] }).alreadyMigrated, ["."]);
  assert.equal(rerun.changes["src/start/next/fonts.css"], undefined);
  assert.equal(rerun.changes["src/start/next/font.ts"], undefined);
});

test("only nonlocal stacks infer a generic fallback; local stacks keep authored fallbacks", async () => {
  const out = await migrate({
    "app/layout.tsx": layoutWith(
      `import { Fira_Code, Source_Code_Pro } from "next/font/google";
import localFont from "next/font/local";
const fira = Fira_Code({ subsets: ["latin"], variable: "--fira" });
const source = Source_Code_Pro({ subsets: ["latin"], variable: "--source" });
const geistMono = localFont({ src: "./GeistMono-Variable.woff2", variable: "--geist-mono", adjustFontFallback: false });
const brand = localFont({ src: "./codemod-sans.woff2", variable: "--brand", adjustFontFallback: false });
const barcode = localFont({ src: "./Barcode.woff2", variable: "--barcode", adjustFontFallback: false });
const decoder = localFont({ src: "./Decoder Serif.woff2", variable: "--decoder", adjustFontFallback: false });
const own = localFont({ src: "./Code-Book.woff2", variable: "--own", adjustFontFallback: false, fallback: ["Georgia", "serif"] });`,
      "className={[fira, source, geistMono, brand, barcode, decoder, own].map((f) => f.variable).join(\" \")}",
    ),
    "app/GeistMono-Variable.woff2": "font",
    "app/codemod-sans.woff2": "font",
    "app/Barcode.woff2": "font",
    "app/Decoder Serif.woff2": "font",
    "app/Code-Book.woff2": "font",
  });
  const css = out["src/start/next/fonts.css"]!;
  const stack = (variable: string) => new RegExp(`  ${variable}: (.*);`).exec(css)?.[1];
  assert.deepEqual(
    ["--fira", "--source", "--geist-mono", "--brand", "--barcode", "--decoder", "--own"].map(stack),
    [
      '"Fira Code", ui-monospace, monospace',
      '"Source Code Pro", ui-monospace, monospace',
      '"nf GeistMono-Variable"',
      '"nf codemod-sans"',
      '"nf Barcode"',
      '"nf Decoder Serif"',
      // An explicit fallback is used as written.
      '"nf Code-Book", Georgia, serif',
    ],
  );
});

test("the build requests the whole Inter weight range and only the app's own resources reach the browser", async () => {
  const out = await migrate({
    "app/layout.tsx": layoutWith(`import { Inter } from "next/font/google";\nconst inter = Inter({ subsets: ["latin"] });`, "className={inter.className}"),
  });
  assert.match(out["vite.config.ts"]!, /googleFonts\(\[.*Inter:wght@100\.\.900&display=swap.*"preload":\["latin"\]/);
  assert.doesNotMatch(out["src/routes/__root.tsx"]!, /fonts\.(googleapis|gstatic)\.com/);
  assert.match(out["src/routes/__root.tsx"]!, /\.\.\.googleFontPreloads/);
  assert.ok(out["src/start/google-fonts.ts"]);
});

test("Google calls with unproved options get no downloaded face and keep a site warning", async () => {
  const files = {
    "app/fonts.ts": `import { Inter } from "next/font/google";
export const unsupported = Inter({ subsets: ["latin"], axes: ["not-an-axis"], variable: "--unsupported" });
export const malformed = Inter({ subsets: ["latin"], fallback: "serif", variable: "--malformed" });
export const guarded = Inter({ subsets: ["latin"], adjustFontFallback: false, variable: "--guarded" });
export const ordinary = Inter({ subsets: ["latin"], variable: "--ordinary" });`,
  };
  const run = await runFixture(fixtureApp(files));
  assert.equal(run.status, "succeeded");
  const { flagged, report } = run.output as {
    flagged: Awaited<ReturnType<typeof outputOf>>["flagged"];
    report: MigrationReport;
  };
  assert.deepEqual(flagged.filter(flag => /unsupported Google font options/.test(flag.why)).map(flag => flag.line), [2, 3]);
  assert.deepEqual(flagged.filter(flag => /fallback metrics/.test(flag.why)).map(flag => flag.line), [5]);
  assert.doesNotMatch(run.changes["src/start/next/fonts.css"]!, /--unsupported|--malformed/);
  assert.match(run.changes["src/start/next/fonts.css"]!, /--guarded|--ordinary/);
  assert.ok(!report.issues.some(issue => issue.id === "remote-font-delivery"));
});

test("a still-remote browser font is reported at its own site, not beside a self-hosted call", async () => {
  const files = {
    "package.json": withGeist("latest"),
    "app/layout.tsx": layoutWith(
      `import { GeistSans } from "geist/font/sans";\nimport { Inter } from "next/font/google";\nconst inter = Inter({ subsets: ["latin"], adjustFontFallback: false });`,
      "className={[GeistSans.variable, inter.className].join(' ')}",
    ),
  };
  const run = await runFixture(fixtureApp(files));
  assert.equal(run.status, "succeeded");
  const { report } = run.output as { report: MigrationReport };
  const delivery = report.issues.find(issue => issue.id === "remote-font-delivery");
  assert.equal(delivery?.severity, "changes-behavior");
  assert.deepEqual(delivery?.locations.map(({ file, line }) => [file, line]), [["app/layout.tsx", 1]]);
  assert.match(run.changes["src/routes/__root.tsx"]!, /fonts\.googleapis\.com\/css2\?family=Geist:/);
  assert.doesNotMatch(run.changes["src/routes/__root.tsx"]!, /fonts\.googleapis\.com\/css2\?family=Inter:/);
});

test("two calls sharing a CSS family are flagged only for different effective font options", async () => {
  const distinct = (second: string) => outputOf({
    "app/fonts.ts": `import { Inter } from "next/font/google";
export const first = Inter({ weight: "400", adjustFontFallback: false, preload: false });
export const second = Inter({ weight: "400", adjustFontFallback: false, preload: false${second} });`,
  });
  for (const second of [', display: "optional"', ', fallback: ["Georgia"]']) {
    const { flagged } = await distinct(second);
    assert.deepEqual(flagged.filter(flag => flag.why.includes("loaded with different options")).map(flag => [flag.file, flag.line]), [["app/fonts.ts", 3]]);
  }
  assert.deepEqual((await distinct("")).flagged, []);
});

test("next/font/google imports go to a module with one loader per imported font", async () => {
  const out = await migrate({
    "app/fonts.ts": `import { Geist_Mono as Mono } from "next/font/google";\nexport const mono = Mono({ weight: "400" });\n`,
  });
  assert.equal(out["app/fonts.ts"], `import { Geist_Mono as Mono } from "../src/start/next/font-google";\nexport const mono = Mono({ weight: "400" });\n`);
  assert.match(out["src/start/next/font-google.ts"]!, /export const Geist_Mono = \(options: FontOptions = \{\}\) => nextFont\("Geist Mono", options\);/);
});

test("a next/font/local font's face points at its file from fonts.css", async () => {
  const out = await migrate({
    "app/fonts.ts": `import localFont from "next/font/local";\nexport const heading = localFont({ src: "../assets/CalSans.woff2", variable: "--font-heading" });\n`,
    "assets/CalSans.woff2": "font",
  });
  assert.ok(out["src/start/next/fonts.css"]!.includes(`@font-face {
  font-family: "nf CalSans";
  src: url("../../../assets/CalSans.woff2") format("woff2");
  font-display: swap;
}`));
});

test("local font descriptors, classes and variables agree with the stock Next loader", async () => {
  const require = createRequire(import.meta.url);
  const stockLocal = require("next/dist/compiled/@next/font/dist/local/loader.js").default;
  const stockCss = require("next/dist/build/webpack/loaders/next-font-loader/postcss-next-font.js").default;
  const postcss = require("postcss");
  const stockFont = readFileSync(require.resolve("next/dist/next-devtools/server/font/geist-latin.woff2"));
  const options: FontOptions[] = [
    {
      src: [{ path: "./Fable.woff2" }, { path: "./Fable-Bold.woff2", weight: "700", style: "normal" }],
      variable: "--unrestricted", weight: "400", style: "italic", display: "block", adjustFontFallback: false,
      fallback: ["Named Serif", "serif"],
    },
    {
      src: "./Fable.woff2", variable: "--restricted", weight: "500", style: "italic", adjustFontFallback: false,
      declarations: [
        { prop: "unicode-range", value: "U+0370-03FF" },
        { prop: "size-adjust", value: "92%" },
        { prop: "font-feature-settings", value: '"kern" off' },
      ],
    },
    {
      src: [{ path: "./Fable.woff2", weight: "100 900", style: "oblique 0deg 15deg" }],
      variable: "--named", adjustFontFallback: false,
      declarations: [
        { prop: "font-family", value: '"Named Fable"' },
        { prop: "ascent-override", value: "83%" },
      ],
    },
    { src: "./Wren.woff2", variable: "--automatic", fallback: ["serif"] },
    { src: "./Wren.woff2", variable: "--automatic-serif", adjustFontFallback: "Times New Roman", fallback: ["monospace"] },
  ];
  const out = await migrate({
    "app/fonts.ts": `import load from "next/font/local";\n${options.map((option, i) => `export const f${i} = load(${JSON.stringify(option)});`).join("\n")}`,
    "app/Fable.woff2": "fixture placeholder",
    "app/Fable-Bold.woff2": "fixture placeholder",
    "app/Wren.woff2": "fixture placeholder",
  });
  const { localFont, css } = await emittedFonts(out);
  const migrated = postcss.parse(css);
  const stack = (value: string, family: string) =>
    value.replace(/['"]([^'"]+)['"]/g, (whole, name: string) =>
      name === family ? "<family>" : name === `${family} Fallback` ? "<family> Fallback" : whole);
  const declarations = (rule: { nodes: { prop: string; value: string }[] }, family: string) =>
    rule.nodes.map(({ prop, value }) => [
      prop,
      prop === "font-family" || prop.startsWith("--") ? stack(value, family)
        : prop === "src" ? value.replace(/url\(["']?[^)]*\/([^/'")]+)["']?\)/, "url($1)").replaceAll("'", '"')
        : value,
    ]);
  const foundFamilies = [];
  for (const [i, option] of options.entries()) {
    const font = localFont(option);
    const family = /^"([^"]+)"/.exec(font.style.fontFamily)![1]!;
    foundFamilies.push(family);
    const nextFamily = option.declarations?.find(d => d.prop === "font-family")?.value.replaceAll('"', "") ?? `Next_Fable_${i}`;
    // Next's own shipped font provides real fontkit metrics. Label each buffer
    // with the fixture path so the loader's emitted URLs still identify each src.
    const sources = new WeakMap<Buffer, string>();
    const stock = await stockLocal({
      functionName: "", variableName: nextFamily, data: [option],
      emitFontFile: (bytes: Buffer) => `/next/${sources.get(bytes)}`,
      resolve: async (path: string) => path,
      loaderContext: { fs: { readFile: (path: string, callback: (error: null, bytes: Buffer) => void) => {
        const bytes = Buffer.from(stockFont);
        sources.set(bytes, path.slice(2));
        callback(null, bytes);
      } } },
    });
    const exports: { name: string; value: NextFont["style"] }[] = [];
    const expected = (await postcss(stockCss({ ...stock, exports })).process(stock.css, { from: undefined })).root.nodes;
    const faces = migrated.nodes.filter((rule: { name?: string; nodes?: { prop: string; value: string }[] }) =>
      rule.name === "font-face" && rule.nodes?.some(d => d.prop === "font-family" && [`"${family}"`, `"${family} Fallback"`].includes(d.value)));
    const classRule = migrated.nodes.find((rule: { selector?: string }) => rule.selector === `.${font.className}`);
    const variableRule = migrated.nodes.find((rule: { selector?: string }) => rule.selector === `.${font.variable}`);
    assert.ok(classRule && variableRule, `missing rules for ${option.variable} (${font.style.fontFamily})`);
    assert.deepEqual([...faces, classRule, variableRule].map(rule => declarations(rule, family)),
      expected.map((rule: Parameters<typeof declarations>[0]) => {
        const props = declarations(rule, nextFamily);
        // Only the derived metric descriptors are intentionally omitted;
        // literal size/ascent descriptors from the author's primary face stay.
        return props.some(([prop, value]) => prop === "font-family" && value === "<family> Fallback")
          ? props.filter(([prop]) => !/^(?:size-adjust|(?:ascent|descent|line-gap)-override)$/.test(prop!))
          : props;
      }));
    const nextStyle = exports[0]!.value;
    assert.equal(stack(font.style.fontFamily, family), stack(nextStyle.fontFamily, nextFamily));
    assert.equal(font.style.fontWeight, nextStyle.fontWeight);
    assert.equal(font.style.fontStyle, nextStyle.fontStyle);
  }
  assert.equal(new Set(foundFamilies).size, options.length);
  assert.equal(foundFamilies[2], "Named Fable");
});

test("unreadable local descriptors are flagged by the font binding, not applied halfway", async () => {
  const files = {
    "app/fonts.ts": `import load from "next/font/local";
const range = "U+0370-03FF";
export const computed = load({ src: "./Fable.woff2", declarations: [{ prop: "unicode-range", value: range }] });
export const malformed = load({ src: "./Fable.woff2", declarations: [{ prop: "size-adjust", value: 90 }] });
export const reserved = load({ src: "./Fable.woff2", declarations: [{ prop: "src", value: "url(custom.woff2)" }] });`,
    "app/Fable.woff2": "fixture placeholder",
  };
  const { flagged } = await outputOf(files);
  assert.equal(flagged.length, 3);
  for (const [i, binding] of ["computed", "malformed", "reserved"].entries()) {
    assert.equal(flagged[i]!.line, i + 3);
    assert.match(flagged[i]!.why, new RegExp(`${binding}.*declarations.*@font-face`));
  }
  assert.doesNotMatch((await migrate(files))["src/start/next/fonts.css"] ?? "", /@font-face/);
});

// Use two local TrueType fonts which both contain A-Z. These inputs keep the
// browser check offline and avoid committing binary fixtures.
const { CHROME, FONT_PREFIX_TTF, FONT_PREFIX_POSTSCRIPT, FONT_BODY_TTF, FONT_BODY_POSTSCRIPT } = process.env;
test("Chromium prints the second local face when the first face only claims Greek", {
  skip: !(CHROME && FONT_PREFIX_TTF && FONT_BODY_TTF && FONT_BODY_POSTSCRIPT),
}, async () => {
  const prefix = {
    src: "./Sparrow.ttf", variable: "--prefix", adjustFontFallback: false,
    declarations: [{ prop: "unicode-range", value: "U+0370-03FF" }],
  };
  const body = { src: "./Fable.ttf", variable: "--body", adjustFontFallback: false };
  const automatic = { src: "./Fable.ttf", variable: "--automatic", fallback: ["monospace"] };
  const out = await migrate({
    "app/fonts.ts": `import load from "next/font/local";
export const prefix = load(${JSON.stringify(prefix)});
export const body = load(${JSON.stringify(body)});
export const automatic = load(${JSON.stringify(automatic)});`,
    "app/Sparrow.ttf": "fixture placeholder",
    "app/Fable.ttf": "fixture placeholder",
  });
  const { localFont, css } = await emittedFonts(out);
  const dir = mkdtempSync(join(tmpdir(), "local-font-browser-"));
  try {
    copyFileSync(FONT_PREFIX_TTF!, join(dir, "Sparrow.ttf"));
    copyFileSync(FONT_BODY_TTF!, join(dir, "Fable.ttf"));
    const sheet = join(dir, "fonts.css");
    writeFileSync(sheet, css.replaceAll("../../../app/", "./"));
    const html = join(dir, "index.html");
    writeFileSync(html, `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="./fonts.css">
<body class="${localFont(prefix).variable} ${localFont(body).variable}">
<p style="font-family:var(--prefix),var(--body)">AZ</p></body>`);
    const embedded = (name: string) => {
      const pdf = join(dir, `${name}.pdf`);
      execFileSync(CHROME!, [
        "--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-background-networking",
        "--host-resolver-rules=MAP * ~NOTFOUND", "--no-pdf-header-footer",
        `--user-data-dir=${join(dir, "profile")}`, `--print-to-pdf=${pdf}`, pathToFileURL(html).href,
      ], { timeout: 20_000, stdio: "pipe" });
      return [...new Set([...readFileSync(pdf, "latin1").matchAll(/\/BaseFont\s+\/[A-Z]{6}\+([^\s/<]+)/g)]
        .map(match => match[1]))];
    };
    assert.deepEqual(embedded("normal"), [FONT_BODY_POSTSCRIPT]);
    if (FONT_PREFIX_POSTSCRIPT) {
      // Simulate a failed font fetch. Use an installed substitute for Arial on
      // CI, without changing the fallback face ID or the order of the stack.
      assert.match(css, /src: local\("Arial"\)/);
      writeFileSync(sheet, css.replaceAll("../../../app/", "./")
        .replace('local("Arial")', `local(${JSON.stringify(FONT_PREFIX_POSTSCRIPT)})`));
      rmSync(join(dir, "Fable.ttf"));
      writeFileSync(html, `<!doctype html><link rel="stylesheet" href="./fonts.css">
<body class="${localFont(automatic).variable}"><p style="font-family:var(--automatic)">AZ</p></body>`);
      assert.deepEqual(embedded("blocked"), [FONT_PREFIX_POSTSCRIPT]);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a font call whose options aren't literals is flagged", async () => {
  const { flagged } = await outputOf({
    "app/fonts.ts": `import { Inter } from "next/font/google";\nconst subsets = ["latin"];\nexport const inter = Inter({ subsets });\n`,
  });
  assert.deepEqual(flagged, [{ file: "app/fonts.ts", line: 3, why: "font options aren't literals, so fonts.css has no rule for this font's classes" }]);
});

test("geist/font serves Geist from the geist package's own files, with its CSS variable, not from Google Fonts", async () => {
  const out = await migrate({
    "package.json": withGeist("^1.3.1"),
    "app/layout.tsx": layoutWith(`import { GeistMono } from "geist/font/mono";`, "className={GeistMono.variable}"),
  });
  assert.ok(out["src/start/next/fonts.css"]!.includes(`@font-face {
  font-family: "Geist Mono";
  src: url("next-to-start-geist-fonts/geist-mono/GeistMono-Variable.woff2") format("woff2");
  font-display: swap;
  font-weight: 100 900;
  font-style: normal;
}`));
  assert.match(out["src/start/next/fonts.css"]!, /\.[a-z][a-z0-9-]+ \{\n  --font-geist-mono: "Geist Mono", ui-monospace, monospace;\n\}/);
  assert.doesNotMatch(out["src/routes/__root.tsx"]!, /fonts\.(googleapis|gstatic)\.com/);
  assert.ok(out["vite.config.ts"]!.includes(`{ find: /^next-to-start-geist-fonts\\//, replacement: \`\${nodePath.join(nodePath.dirname(createRequire(import.meta.url).resolve("geist/font/sans")), "fonts")}/\` },`));
  assert.match(out["vite.config.ts"]!, /^import \{ createRequire \} from "node:module";$/m);
});

test("geist/font on a geist range the migration can't vouch for loads from Google Fonts and is flagged", async () => {
  const files = {
    "package.json": withGeist("latest"),
    "app/layout.tsx": layoutWith(`import { GeistSans } from "geist/font/sans";`, "className={GeistSans.className}"),
  };
  const out = await migrate(files);
  assert.ok(out["src/routes/__root.tsx"]!.includes("https://fonts.googleapis.com/css2?family=Geist:wght@100..900&display=swap"));
  assert.doesNotMatch(out["vite.config.ts"]!, /next-to-start-geist-fonts/);
  const { flagged } = await outputOf(files);
  assert.deepEqual(
    flagged.map((f) => [f.file, f.line]),
    [["app/layout.tsx", 1]],
  );
});

// A pnpm monorepo: the app uses @demo/ui, which uses @demo/tokens; @demo/unrelated isn't used.
const monorepo = (extra: Record<string, string> = {}) => ({
  "package.json": JSON.stringify({ name: "root", private: true }),
  "pnpm-workspace.yaml": "packages:\n  - apps/*\n  - packages/*\n",
  "apps/web/package.json": manifest({ name: "web", dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7", "@demo/ui": "workspace:*" } }),
  "apps/web/app/layout.tsx": layoutWith(`import { brand } from "@demo/ui/font";\nimport { mono } from "@demo/tokens/mono";`, "className={`${brand.variable} ${mono.variable}`}"),
  "apps/web/app/page.tsx": "export default function Home() {\n  return <h1>Home</h1>;\n}\n",
  "packages/ui/package.json": JSON.stringify({ name: "@demo/ui", exports: { "./*": "./src/*.ts" }, dependencies: { "@demo/tokens": "workspace:*" }, peerDependencies: { next: "*" } }),
  "packages/ui/src/font.ts": `import localFont from "next/font/local";\n\nexport const brand = localFont({\n  src: "./fonts/woff2/brand.woff2",\n  weight: "400 700",\n  display: "swap",\n  variable: "--brand",\n  adjustFontFallback: false,\n});\n`,
  "packages/ui/src/fonts/woff2/brand.woff2": "font",
  "packages/tokens/package.json": JSON.stringify({ name: "@demo/tokens", exports: { "./*": "./src/*.ts" } }),
  "packages/tokens/src/mono.ts": `import localFont from "next/font/local";\n\nexport const mono = localFont({\n  src: [\n    { path: "../assets/Mono-Regular.woff2", weight: "400", style: "normal" },\n    { path: "../assets/Mono-Bold.woff2", weight: "700", style: "normal" },\n  ],\n  variable: "--mono",\n  adjustFontFallback: false,\n});\n`,
  "packages/tokens/assets/Mono-Regular.woff2": "font",
  "packages/tokens/assets/Mono-Bold.woff2": "font",
  "packages/unrelated/package.json": JSON.stringify({ name: "@demo/unrelated" }),
  "packages/unrelated/src/font.ts": `import localFont from "next/font/local";\nexport const other = localFont({ src: "./Other.woff2", variable: "--other" });\n`,
  "packages/unrelated/src/Other.woff2": "font",
  // An installed package's own font call isn't the workspace's.
  "packages/ui/node_modules/some-lib/font.js": `import localFont from "next/font/local";\nexport const lib = localFont({ src: "./Lib.woff2", variable: "--lib" });\n`,
  ...extra,
});

test("fonts a workspace package the app uses declares get faces from its files and their CSS variable classes", async () => {
  const out = await migrate(monorepo());
  const css = out["apps/web/src/start/next/fonts.css"]!;
  assert.ok(css.includes(`@font-face {
  font-family: "nf brand";
  src: url("../../../../../packages/ui/src/fonts/woff2/brand.woff2") format("woff2");
  font-display: swap;
  font-weight: 400 700;
}`), css);
  assert.match(css, /\.[a-z][a-z0-9-]+ \{\n  --brand: "nf brand";\n\}/);
  // Reached through @demo/ui: each file of the call's src array is a face.
  assert.ok(css.includes(`src: url("../../../../../packages/tokens/assets/Mono-Regular.woff2") format("woff2");
  font-display: swap;
  font-weight: 400;
  font-style: normal;`), css);
  assert.ok(css.includes(`url("../../../../../packages/tokens/assets/Mono-Bold.woff2")`), css);
  assert.match(css, /\.[a-z][a-z0-9-]+ \{\n  --mono: "nf Mono-Regular";\n\}/);
  assert.doesNotMatch(css, /Other|Lib\.woff2|--other|--lib/);
  assert.ok(out["apps/web/src/routes/__root.tsx"]!.includes("fonts.css"));
  // The package's own code is left as it is: vite.config's next/font/local alias reaches it.
  assert.equal(out["packages/ui/src/font.ts"], undefined);
});

test("a workspace package's font file that isn't there, or isn't a relative path, is flagged and gets no face", async () => {
  const files = monorepo({
    "packages/ui/src/font.ts": `import localFont from "next/font/local";\n\nexport const brand = localFont({ src: "./fonts/missing.woff2", variable: "--brand", adjustFontFallback: false });\nexport const remote = localFont({ src: "https://example.com/x.woff2", variable: "--remote", adjustFontFallback: false });\n`,
  });
  const out = await migrate(files);
  assert.doesNotMatch(out["apps/web/src/start/next/fonts.css"]!, /missing\.woff2|example\.com/);
  // Its classes are still declared, without injecting an extra generic fallback.
  assert.match(out["apps/web/src/start/next/fonts.css"]!, /\.[a-z][a-z0-9-]+ \{\n  --brand: "nf missing";\n\}/);
  const { flagged } = await outputOf(files);
  assert.deepEqual(
    flagged.filter((f) => f.file.startsWith("packages/")),
    [
      { file: "packages/ui/src/font.ts", line: 3, why: "font file packages/ui/src/fonts/missing.woff2 doesn't exist, so fonts.css has no @font-face for it" },
      { file: "packages/ui/src/font.ts", line: 4, why: `font file "https://example.com/x.woff2" isn't a path relative to packages/ui/src/font.ts, so fonts.css has no @font-face for it` },
    ],
  );
});

test("next/font/local without a default import is flagged", async () => {
  const { flagged } = await outputOf({
    "app/fonts.ts": `import * as fonts from "next/font/local";\nexport const heading = fonts.default({ src: "./CalSans.woff2" });\n`,
  });
  assert.deepEqual(flagged, [{ file: "app/fonts.ts", line: 1, why: "next/font/local imported without a default import the migration follows, so fonts.css has no rule for its fonts' classes" }]);
});

test("next/font/google's stand-in imports nothing when the app uses no Google font", async () => {
  const out = await migrate({});
  assert.doesNotMatch(out["src/start/next/font-google.ts"]!, /^import /m);
});

test("an unrelated nested package cannot reserve the selected app's font namespace", async () => {
  const files = {
    "app/layout.tsx": layoutWith(`import { Inter } from "next/font/google";\nconst inter = Inter({ variable: "--body" });`, "className={inter.className}"),
  };
  const app = await migrate(files);
  const sibling = await migrate({ ...files,
    "apps/other/package.json": JSON.stringify({ name: "other", private: true }),
    "apps/other/site.css": ".next-to-start-font-class-1 { color: blue; }",
  });
  for (const file of ["src/start/next/fonts.css", "src/start/next/font.ts"]) assert.equal(sibling[file], app[file]);
});

test("the local font runtime typechecks at a Next app's ES2017 target with ESNext libraries", () => {
  const require = createRequire(import.meta.url);
  execFileSync(process.execPath, [require.resolve("typescript/bin/tsc"), "--noEmit", "--skipLibCheck", "--strict",
    "--target", "ES2017", "--lib", "esnext,dom", fileURLToPath(new URL("../stand-ins/next/font.ts", import.meta.url))]);
});
