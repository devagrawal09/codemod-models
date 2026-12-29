import { test } from "node:test";
import assert from "node:assert/strict";

import type { MigrationReport } from "@codemod-models/migration-report";
import { fixtureApp, manifest, migrate, outputOf, runFixture } from "./harness.ts";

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
  assert.match(out["src/start/next/fonts.css"]!, /\.__nfv_font_inter_inter \{\n  --font-inter: Inter, system-ui, sans-serif;\n\}/);
  assert.match(out["src/start/next/fonts.css"]!, /\.__nf_inter \{\n  font-family: Inter, system-ui, sans-serif;\n\}/);
});

test("the generic fallback goes by whole words of the family: Mono and Code are monospace, a name that only contains 'code' isn't", async () => {
  const out = await migrate({
    "app/layout.tsx": layoutWith(
      `import { Fira_Code, Source_Code_Pro } from "next/font/google";
import localFont from "next/font/local";
const fira = Fira_Code({ subsets: ["latin"], variable: "--fira" });
const source = Source_Code_Pro({ subsets: ["latin"], variable: "--source" });
const geistMono = localFont({ src: "./GeistMono-Variable.woff2", variable: "--geist-mono" });
const brand = localFont({ src: "./codemod-sans.woff2", variable: "--brand" });
const barcode = localFont({ src: "./Barcode.woff2", variable: "--barcode" });
const decoder = localFont({ src: "./Decoder Serif.woff2", variable: "--decoder" });
const own = localFont({ src: "./Code-Book.woff2", variable: "--own", fallback: ["Georgia", "serif"] });`,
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
      '"nf GeistMono-Variable", ui-monospace, monospace',
      '"nf codemod-sans", system-ui, sans-serif',
      '"nf Barcode", system-ui, sans-serif',
      '"nf Decoder Serif", serif',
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
  assert.match(out["src/start/next/fonts.css"]!, /\.__nfv_font_geist_mono_geist_mono \{\n  --font-geist-mono: "Geist Mono", ui-monospace, monospace;\n\}/);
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
  "packages/ui/src/font.ts": `import localFont from "next/font/local";\n\nexport const brand = localFont({\n  src: "./fonts/woff2/brand.woff2",\n  weight: "400 700",\n  display: "swap",\n  variable: "--brand",\n});\n`,
  "packages/ui/src/fonts/woff2/brand.woff2": "font",
  "packages/tokens/package.json": JSON.stringify({ name: "@demo/tokens", exports: { "./*": "./src/*.ts" } }),
  "packages/tokens/src/mono.ts": `import localFont from "next/font/local";\n\nexport const mono = localFont({\n  src: [\n    { path: "../assets/Mono-Regular.woff2", weight: "400", style: "normal" },\n    { path: "../assets/Mono-Bold.woff2", weight: "700", style: "normal" },\n  ],\n  variable: "--mono",\n});\n`,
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
  assert.match(css, /\.__nfv_brand_nf_brand \{\n  --brand: "nf brand", system-ui, sans-serif;\n\}/);
  // Reached through @demo/ui: each file of the call's src array is a face.
  assert.ok(css.includes(`src: url("../../../../../packages/tokens/assets/Mono-Regular.woff2") format("woff2");
  font-display: swap;
  font-weight: 400;
  font-style: normal;`), css);
  assert.ok(css.includes(`url("../../../../../packages/tokens/assets/Mono-Bold.woff2")`), css);
  assert.match(css, /\.__nfv_mono_nf_mono_regular \{\n  --mono: "nf Mono-Regular", ui-monospace, monospace;\n\}/);
  assert.doesNotMatch(css, /Other|Lib\.woff2|--other|--lib/);
  assert.ok(out["apps/web/src/routes/__root.tsx"]!.includes("fonts.css"));
  // The package's own code is left as it is: vite.config's next/font/local alias reaches it.
  assert.equal(out["packages/ui/src/font.ts"], undefined);
});

test("a workspace package's font file that isn't there, or isn't a relative path, is flagged and gets no face", async () => {
  const files = monorepo({
    "packages/ui/src/font.ts": `import localFont from "next/font/local";\n\nexport const brand = localFont({ src: "./fonts/missing.woff2", variable: "--brand" });\nexport const remote = localFont({ src: "https://example.com/x.woff2", variable: "--remote" });\n`,
  });
  const out = await migrate(files);
  assert.doesNotMatch(out["apps/web/src/start/next/fonts.css"]!, /missing\.woff2|example\.com/);
  // Its classes are still declared, so the variable falls back to the generic family.
  assert.match(out["apps/web/src/start/next/fonts.css"]!, /\.__nfv_brand_nf_missing \{\n  --brand: "nf missing", system-ui, sans-serif;\n\}/);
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
