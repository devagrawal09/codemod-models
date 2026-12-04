import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";

import type { Flag } from "./assets.ts";

export interface FontFile {
  path: string;
  weight?: string;
  style?: string;
}

export type FontSource = string | FontFile[];

/** The options a next/font call takes, as literals. */
export interface FontOptions {
  weight?: string | string[];
  style?: string | string[];
  variable?: string;
  fallback?: string[];
  display?: string;
  subsets?: string[];
  axes?: string[];
  preload?: boolean;
  adjustFontFallback?: boolean | string;
  /** next/font/local only. */
  src?: FontSource;
  declarations?: { prop: string; value: string }[];
}

/** One font the app loads: a next/font/google or next/font/local call, or a geist/font import. */
export interface FontCall {
  file: string;
  /** The family the loader names; null for a local font, which has only its files. */
  family: string | null;
  /** The call's options as written. */
  options: FontOptions;
  /** A local font's files that exist, each with the weight and style its face declares, as paths relative to `file`. */
  sources?: FontFile[];
  /** "geist": the geist package's own font files, which fonts.css serves from the package. */
  kind: "google" | "local" | "geist";
}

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
      if (loader.kind === "local") {
        const { sources, problems } = localSources(file, fontOptions);
        for (const why of problems) flagged.push({ file, line, why });
        calls.push({ file, family: null, options: fontOptions, sources, kind: "local" });
        continue;
      }
      calls.push({ file, family: loader.family, options: fontOptions, kind: loader.kind });
    }
  }
  return { calls, googleExports: [...googleExports].sort(), flagged };
}

/**
 * A next/font/local call's files, each with the weight and style its face declares, as paths
 * relative to the module that makes the call (Next.js resolves `src` from there, `./` or not), and
 * why any is left out: a URL or absolute path, or a file that isn't there.
 */
function localSources(file: string, options: FontOptions): { sources: FontFile[]; problems: string[] } {
  const first = (value: string | string[] | undefined) => [value ?? []].flat()[0];
  const listed: FontFile[] =
    typeof options.src === "string" ? [fontFile(options.src, first(options.weight), first(options.style))] : Array.isArray(options.src) ? options.src : [];
  if (!listed.length) return { sources: [], problems: ["next/font/local call without `src`, so fonts.css has no @font-face for it"] };
  const sources: FontFile[] = [];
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
    sources.push(fontFile(source.path, source.weight, source.style));
  }
  return { sources, problems };
}

function fontFile(path: string, weight: string | undefined, style: string | undefined): FontFile {
  return { path, ...(weight === undefined ? {} : { weight }), ...(style === undefined ? {} : { style }) };
}

function resolveFrom(file: string, path: string): string {
  const dir = file.split("/").slice(0, -1);
  for (const part of path.split("/")) {
    if (part === "..") dir.pop();
    else if (part !== ".") dir.push(part);
  }
  return dir.join("/");
}
