import { fontParts, localFamily } from "../../stand-ins/next/font.ts";
import type { FontCall } from "./types.ts";

const familyOf = (exportName: string) => exportName.replace(/_/g, " ");

/** The family a call's classes are named after: the loader's, or for a local font the one its files give. */
const familyNameOf = (call: FontCall) => call.family ?? localFamily(call.options);

/** Where the geist package keeps its variable fonts, under dist/fonts: every version that has geist/font/sans (1.1 on) ships them. */
const GEIST_FILES: Record<string, string> = { Geist: "geist-sans/Geist-Variable.woff2", "Geist Mono": "geist-mono/GeistMono-Variable.woff2" };

/**
 * The prefix fonts.css gives the geist package's font files. The package's exports don't include
 * them, so vite.config.ts aliases the prefix to the package's dist/fonts (geistFontsAlias).
 */
export const GEIST_FONTS_PREFIX = "next-to-start-geist-fonts/";

/** The vite.config.ts import and resolve.alias entry that point GEIST_FONTS_PREFIX at the installed geist package's fonts. */
export const geistFontsAlias = {
  imports: ['import { createRequire } from "node:module";'],
  lines: [
    `      { find: /^${GEIST_FONTS_PREFIX.replace(/\//g, "\\/")}/, replacement: \`\${nodePath.join(nodePath.dirname(createRequire(import.meta.url).resolve("geist/font/sans")), "fonts")}/\` },`,
  ],
};

/** Weight ranges of common variable Google fonts: a call without `weight` loads the whole range. */
const VARIABLE_WEIGHTS: Record<string, string> = {
  Inter: "100..900", Geist: "100..900", "Geist Mono": "100..900", Roboto: "100..900", "Roboto Mono": "100..700",
  "Open Sans": "300..800", Montserrat: "100..900", Raleway: "100..900", Nunito: "200..1000", "Nunito Sans": "200..1000",
  "Work Sans": "100..900", "DM Sans": "100..1000", Manrope: "200..800", "Plus Jakarta Sans": "200..800", Outfit: "100..900",
  "Space Grotesk": "300..700", "JetBrains Mono": "100..800", "Fira Code": "300..700", "IBM Plex Sans": "100..700",
  "Source Sans 3": "200..900", "Noto Sans": "100..900", Lexend: "100..900", Figtree: "300..900", Onest: "100..900",
  Mulish: "200..1000", Rubik: "300..900", Karla: "200..800", Archivo: "100..900", Sora: "100..800", Urbanist: "100..900",
  "Playfair Display": "400..900", Lora: "400..700", Merriweather: "300..900", Oswald: "200..700", Quicksand: "300..700",
  Cabin: "400..700", Caveat: "400..700", "Bricolage Grotesque": "200..800", "Instrument Sans": "400..700", "Red Hat Display": "300..900",
};

/** src/start/next/font-google.ts: one loader per font the app imports. */
export function googleFontsModule(exportNames: string[]): string {
  return `// next/font/google without Next.js's font loader. Written by the Next.js to TanStack Start codemod:
// one loader per font the app imports; fonts.css declares the classes they hand back.
${exportNames.length ? 'import { nextFont, type FontOptions } from "./font";\n' : "export {};\n"}${exportNames.map((name) => `\nexport const ${name} = (options: FontOptions = {}) => nextFont(${JSON.stringify(familyOf(name))}, options);`).join("")}
`;
}

/** `to` (relative to the target) as seen from the file `from`. */
function relativePath(from: string, to: string): string {
  const fromDir = from.split("/").slice(0, -1);
  const parts = to.split("/");
  let i = 0;
  while (i < fromDir.length && i < parts.length - 1 && fromDir[i] === parts[i]) i++;
  return `${"../".repeat(fromDir.length - i) || "./"}${parts.slice(i).join("/")}`;
}

function resolveFrom(file: string, path: string): string {
  const dir = file.split("/").slice(0, -1);
  for (const part of path.split("/")) {
    if (part === "..") dir.pop();
    else if (part !== ".") dir.push(part);
  }
  return dir.join("/");
}

const FORMATS: Record<string, string> = { woff2: "woff2", woff: "woff", ttf: "truetype", otf: "opentype", eot: "embedded-opentype" };

/** The Google Fonts stylesheet URL for the app's Google font calls, or null when there are none. */
export function googleFontsHref(calls: FontCall[]): string | null {
  const families = new Map<string, { weights: Set<string>; range: boolean; italic: boolean; display: string }>();
  for (const call of calls.filter((c) => c.kind === "google")) {
    const family = familyNameOf(call);
    const entry = families.get(family) ?? { weights: new Set(), range: false, italic: false, display: call.options.display ?? "swap" };
    const weights = [call.options.weight ?? []].flat().filter((w) => w !== "variable");
    if (!weights.length) entry.range = true;
    for (const weight of weights) entry.weights.add(weight);
    if ([call.options.style ?? []].flat().includes("italic")) entry.italic = true;
    families.set(family, entry);
  }
  if (!families.size) return null;
  const params = [...families].sort(([a], [b]) => a.localeCompare(b)).map(([family, entry]) => {
    const range = entry.range ? VARIABLE_WEIGHTS[family] : undefined;
    const weights = range ? [range] : [...entry.weights].sort((a, b) => Number(a) - Number(b));
    let axes = "";
    if (entry.italic) axes = weights.length ? `:ital,wght@${[0, 1].flatMap((i) => weights.map((w) => `${i},${w}`)).join(";")}` : ":ital@0;1";
    else if (weights.length) axes = `:wght@${weights.join(";")}`;
    return `family=${family.replace(/ /g, "+")}${axes}`;
  });
  const display = [...families.values()][0]!.display;
  return `https://fonts.googleapis.com/css2?${params.join("&")}&display=${display}`;
}

/** fonts.css, at `cssFile` (relative to the target): each call's classes and each local font's faces. */
export function fontsCss(calls: FontCall[], cssFile: string): string {
  const rules = new Map<string, string>();
  for (const call of calls) {
    const family = familyNameOf(call);
    const parts = fontParts(family, call.options);
    if (call.kind === "geist") {
      const face = [
        `  font-family: "${family}";`,
        `  src: url(${JSON.stringify(`${GEIST_FONTS_PREFIX}${GEIST_FILES[family]}`)}) format("woff2");`,
        `  font-display: ${call.options.display ?? "swap"};`,
        "  font-weight: 100 900;",
        "  font-style: normal;",
      ];
      rules.set(`face ${family} geist`, `@font-face {\n${face.join("\n")}\n}`);
    }
    if (call.kind === "local") {
      const sources = call.sources ?? [];
      for (const source of sources) {
        const url = relativePath(cssFile, resolveFrom(call.file, source.path));
        const format = FORMATS[source.path.split(".").at(-1)!.toLowerCase()];
        const face = [
          `  font-family: "${family}";`,
          `  src: url(${JSON.stringify(url)})${format ? ` format("${format}")` : ""};`,
          `  font-display: ${call.options.display ?? "swap"};`,
          ...(source.weight ? [`  font-weight: ${source.weight};`] : []),
          ...(source.style ? [`  font-style: ${source.style};`] : []),
        ];
        rules.set(`face ${family} ${url}`, `@font-face {\n${face.join("\n")}\n}`);
      }
    }
    const declarations = [`  font-family: ${parts.stack};`, ...(parts.weight ? [`  font-weight: ${parts.weight};`] : []), ...(parts.style ? [`  font-style: ${parts.style};`] : [])];
    rules.set(parts.className, `.${parts.className} {\n${declarations.join("\n")}\n}`);
    if (parts.variableClass) rules.set(parts.variableClass, `.${parts.variableClass} {\n  ${parts.variable}: ${parts.stack};\n}`);
  }
  return `/* next/font's classes and faces. Written by the Next.js to TanStack Start codemod from the app's font calls. */\n${[...rules.values()].join("\n\n")}\n`;
}
