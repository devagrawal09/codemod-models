// next/font/google, next/font/local and geist/font calls, read from the app's code: the stand-in
// module next/font/google becomes, and fonts.css, which declares the classes each call hands
// back (support/next/font.ts names them the same way) and the local fonts' faces.
import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";

import { fontParts, localFamily, type FontOptions, type FontSource } from "../support/next/font.ts";
import type { Flag } from "./assets.ts";

export interface FontCall {
  file: string;
  family: string;
  options: FontOptions;
  /** "geist": the geist package's own font files, which fonts.css serves from the package. */
  kind: "google" | "local" | "geist";
}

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
  // geist/font/sans is dist/sans.js in every version; its fonts sit beside it in dist/fonts.
  lines: [
    `      { find: /^${GEIST_FONTS_PREFIX.replace(/\//g, "\\/")}/, replacement: \`\${nodePath.join(nodePath.dirname(createRequire(import.meta.url).resolve("geist/font/sans")), "fonts")}/\` },`,
  ],
};

/**
 * Whether fonts.css can serve Geist from the geist package the app declares: its range has to
 * stay on 1.x from 1.1 on, where the variable fonts sit at the same paths. `declared` is the
 * declaration's lowest version and whether it accepts 2.0.0 (null when it can't tell).
 */
export function geistPackaged(declared: { minVersion: string | null; acceptsNextMajor: boolean | null } | undefined): boolean {
  if (!declared?.minVersion || declared.acceptsNextMajor !== false) return false;
  const [major, minor] = declared.minVersion.split(".").map(Number);
  return major === 1 && minor! >= 1;
}

export interface FontScan {
  calls: FontCall[];
  /** next/font/google's exports the app imports: `Geist_Mono`. */
  googleExports: string[];
  flagged: Flag[];
}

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

const familyOf = (exportName: string) => exportName.replace(/_/g, " ");

/** A literal's value: strings, numbers, booleans, arrays and objects of them; undefined for anything else. */
function literal(node: SgNode): unknown {
  switch (node.kind()) {
    case "string":
      return node.text().slice(1, -1);
    case "template_string":
      return node.children().some((c) => c.kind() === "template_substitution") ? undefined : node.text().slice(1, -1);
    case "number":
      return Number(node.text());
    case "true":
      return true;
    case "false":
      return false;
    case "array": {
      const values = node.children().filter((c) => c.isNamed() && c.kind() !== "comment").map(literal);
      return values.includes(undefined) ? undefined : values;
    }
    case "object": {
      const out: Record<string, unknown> = {};
      const members = node.children().filter((c) => c.isNamed() && c.kind() !== "comment");
      if (members.some((m) => m.kind() !== "pair")) return undefined;
      for (const pair of members) {
        const key = pair.field("key")!;
        const value = literal(pair.field("value")!);
        if (value === undefined) return undefined;
        out[key.kind() === "string" ? key.text().slice(1, -1) : key.text()] = value;
      }
      return out;
    }
    default:
      return undefined;
  }
}

/**
 * The font calls in `paths`. A call whose options aren't literals is flagged: its classes have no CSS.
 * geist/font calls are "geist" when `geistFiles` (the app's geist package has its fonts, see
 * geistPackaged), else Google fonts.
 */
export function scanFonts(paths: string[], { geistFiles = false }: { geistFiles?: boolean } = {}): FontScan {
  const calls: FontCall[] = [];
  const googleExports = new Set<string>();
  const flagged: Flag[] = [];
  for (const file of paths) {
    const text = files.read(file);
    if (!/["'](next\/font\/(google|local)|geist\/font\/(sans|mono))["']/.test(text)) continue;
    const root = parse({ text, path: file, language: "tsx" }).root();
    const loaders = new Map<string, { family: string | null; kind: "google" | "local" }>();
    for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
      const source = statement.field("source")?.text().slice(1, -1);
      if (source === "next/font/local") {
        const name = statement.find({ rule: { kind: "identifier", inside: { kind: "import_clause" } } })?.text();
        if (name) loaders.set(name, { family: null, kind: "local" });
        else flagged.push({ file, line: statement.range().start.line + 1, why: "next/font/local imported without a default import the migration follows, so fonts.css has no rule for its fonts' classes" });
      } else if (source === "next/font/google") {
        for (const specifier of statement.findAll({ rule: { kind: "import_specifier" } })) {
          const imported = specifier.field("name")!.text();
          googleExports.add(imported);
          loaders.set(specifier.field("alias")?.text() ?? imported, { family: familyOf(imported), kind: "google" });
        }
      } else if (source === "geist/font/sans" || source === "geist/font/mono") {
        const mono = source.endsWith("mono");
        if (!geistFiles) {
          flagged.push({ file, line: statement.range().start.line + 1, why: "Geist loads from Google Fonts: the app's geist range isn't one whose font files the migration knows (1.x from 1.1), so a Content-Security-Policy has to allow fonts.googleapis.com and fonts.gstatic.com" });
        }
        calls.push({ file, family: mono ? "Geist Mono" : "Geist", options: { variable: mono ? "--font-geist-mono" : "--font-geist-sans" }, kind: geistFiles ? "geist" : "google" });
      }
    }
    if (!loaders.size) continue;
    for (const call of root.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "identifier" } } })) {
      const loader = loaders.get(call.field("function")!.text());
      if (!loader) continue;
      const arg = call.field("arguments")?.children().find((c) => c.isNamed());
      const options = arg ? literal(arg) : {};
      if (!options || typeof options !== "object" || Array.isArray(options)) {
        flagged.push({ file, line: call.range().start.line + 1, why: "font options aren't literals, so fonts.css has no rule for this font's classes" });
        continue;
      }
      const fontOptions = options as FontOptions;
      const line = call.range().start.line + 1;
      if (fontOptions.declarations?.length) flagged.push({ file, line, why: "the font's `declarations` aren't added to its @font-face rules" });
      const family = loader.family ?? localFamily(fontOptions);
      if (loader.kind === "local") {
        // Its classes are declared whatever its files: a face only for each file that is there.
        const { sources, problems } = localSources(file, fontOptions);
        for (const why of problems) flagged.push({ file, line, why });
        calls.push({ file, family, options: { ...fontOptions, src: sources }, kind: "local" });
        continue;
      }
      calls.push({ file, family, options: fontOptions, kind: loader.kind });
    }
  }
  return { calls, googleExports: [...googleExports].sort(), flagged };
}

/**
 * A next/font/local call's files, each with the weight and style its face declares, as paths
 * relative to the module that makes the call (Next.js resolves `src` from there, `./` or not), and
 * why any is left out: a URL or absolute path, or a file that isn't there.
 */
function localSources(file: string, options: FontOptions): { sources: { path: string; weight?: string; style?: string }[]; problems: string[] } {
  const listed: { path: string; weight?: string; style?: string }[] =
    typeof options.src === "string"
      ? [{ path: options.src, weight: [options.weight ?? []].flat()[0], style: [options.style ?? []].flat()[0] }]
      : Array.isArray(options.src)
        ? options.src
        : [];
  if (!listed.length) return { sources: [], problems: ["next/font/local call without `src`, so fonts.css has no @font-face for it"] };
  const sources: typeof listed = [];
  const problems: string[] = [];
  for (const source of listed) {
    if (typeof source?.path !== "string" || /^([a-z][a-z0-9+.-]*:|\/)/i.test(source.path)) {
      problems.push(`font file ${JSON.stringify(source?.path)} isn't a path relative to ${file}, so fonts.css has no @font-face for it`);
      continue;
    }
    const resolved = resolveFrom(file, source.path);
    if (!files.exists(resolved)) {
      problems.push(`font file ${resolved} doesn't exist, so fonts.css has no @font-face for it`);
      continue;
    }
    sources.push(source);
  }
  return { sources, problems };
}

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
    const entry = families.get(call.family) ?? { weights: new Set(), range: false, italic: false, display: call.options.display ?? "swap" };
    const weights = [call.options.weight ?? []].flat().filter((w) => w !== "variable");
    if (!weights.length) entry.range = true;
    for (const weight of weights) entry.weights.add(weight);
    if ([call.options.style ?? []].flat().includes("italic")) entry.italic = true;
    families.set(call.family, entry);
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
    const parts = fontParts(call.family, call.options);
    if (call.kind === "geist") {
      // The geist package's own declaration: one variable face over the whole weight range.
      const face = [
        `  font-family: "${call.family}";`,
        `  src: url(${JSON.stringify(`${GEIST_FONTS_PREFIX}${GEIST_FILES[call.family]}`)}) format("woff2");`,
        `  font-display: ${call.options.display ?? "swap"};`,
        "  font-weight: 100 900;",
        "  font-style: normal;",
      ];
      rules.set(`face ${call.family} geist`, `@font-face {\n${face.join("\n")}\n}`);
    }
    if (call.kind === "local") {
      const sources: { path: string; weight?: string; style?: string }[] =
        typeof call.options.src === "string" ? [{ path: call.options.src, weight: [call.options.weight ?? []].flat()[0], style: [call.options.style ?? []].flat()[0] }] : ((call.options.src ?? []) as Exclude<FontSource, string>);
      for (const source of sources) {
        const url = relativePath(cssFile, resolveFrom(call.file, source.path));
        const format = FORMATS[source.path.split(".").at(-1)!.toLowerCase()];
        const face = [
          `  font-family: "${call.family}";`,
          `  src: url(${JSON.stringify(url)})${format ? ` format("${format}")` : ""};`,
          `  font-display: ${call.options.display ?? "swap"};`,
          ...(source.weight ? [`  font-weight: ${source.weight};`] : []),
          ...(source.style ? [`  font-style: ${source.style};`] : []),
        ];
        rules.set(`face ${call.family} ${url}`, `@font-face {\n${face.join("\n")}\n}`);
      }
    }
    const declarations = [`  font-family: ${parts.stack};`, ...(parts.weight ? [`  font-weight: ${parts.weight};`] : []), ...(parts.style ? [`  font-style: ${parts.style};`] : [])];
    rules.set(parts.className, `.${parts.className} {\n${declarations.join("\n")}\n}`);
    if (parts.variableClass) rules.set(parts.variableClass, `.${parts.variableClass} {\n  ${parts.variable}: ${parts.stack};\n}`);
  }
  return `/* next/font's classes and faces. Written by the Next.js to TanStack Start codemod from the app's font calls. */\n${[...rules.values()].join("\n\n")}\n`;
}
