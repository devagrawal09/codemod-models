import { test } from "node:test";
import assert from "node:assert/strict";

import { migrate, outputOf } from "./harness.ts";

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

test("the root route loads the app's Google fonts, with the whole weight range of a variable font", async () => {
  const out = await migrate({
    "app/layout.tsx": layoutWith(`import { Inter } from "next/font/google";\nconst inter = Inter({ subsets: ["latin"] });`, "className={inter.className}"),
  });
  assert.ok(out["src/routes/__root.tsx"]!.includes(`{ rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap" }`));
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
  });
  assert.ok(out["src/start/next/fonts.css"]!.includes(`@font-face {
  font-family: 'nf CalSans';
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

test("next/font/google's stand-in imports nothing when the app uses no Google font", async () => {
  const out = await migrate({});
  assert.doesNotMatch(out["src/start/next/font-google.ts"]!, /^import /m);
});
