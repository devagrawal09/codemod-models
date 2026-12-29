import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";

import type { Flag } from "./assets.ts";
import { googleFontOptionsProblem, googleFontUrl } from "./google-fonts.ts";
import { findNextImports } from "./syntax.ts";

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
  line: number;
  /** The family the loader names; null for a local font, which has only its files. */
  family: string | null;
  /** The call's options as written. */
  options: FontOptions;
  /** A local font's files that exist, each with the weight and style its face declares, as paths relative to `file`. */
  sources?: FontFile[];
  /** "geist": the geist package's own font files, which fonts.css serves from the package. */
  kind: "google" | "local" | "geist" | "geist-fallback";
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

/** Cook JS literal strings without executing the app. Font descriptors often quote feature tags. */
function stringLiteral(text: string): string {
  return text.slice(1, -1).replace(
    /\\(?:u\{([0-9a-fA-F]+)\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|(\r\n?|[\n\u2028\u2029])|(.))/gs,
    (_, codePoint: string | undefined, unit: string | undefined, byte: string | undefined, newline: string | undefined, char: string | undefined) => {
      const hex = codePoint ?? unit ?? byte;
      if (hex) {
        const code = parseInt(hex, 16);
        return code <= 0x10ffff ? String.fromCodePoint(code) : "\ufffd";
      }
      if (newline) return "";
      const escapes: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", v: "\v", f: "\f", "0": "\0" };
      return char && Object.hasOwn(escapes, char) ? escapes[char]! : char ?? "";
    },
  );
}

/** A literal's value: strings, numbers, booleans, arrays and objects of them; undefined for anything else. */
function literal(node: SgNode): unknown {
  switch (node.kind()) {
    case "string":
      return stringLiteral(node.text());
    case "template_string":
      return node.children().some((c) => c.kind() === "template_substitution") ? undefined : stringLiteral(node.text());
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
      const out: Record<string, unknown> = Object.create(null);
      const members = node.children().filter((c) => c.isNamed() && c.kind() !== "comment");
      if (members.some((m) => m.kind() !== "pair")) return undefined;
      for (const pair of members) {
        const key = pair.field("key")!;
        const value = literal(pair.field("value")!);
        if (value === undefined) return undefined;
        if (!["string", "identifier", "property_identifier"].includes(String(key.kind()))) return undefined;
        out[key.kind() === "string" ? stringLiteral(key.text()) : key.text()] = value;
      }
      return out;
    }
    default:
      return undefined;
  }
}

function declarationsProblem(value: unknown): string | undefined {
  if (!Array.isArray(value)) return "expected a literal array of { prop, value }";
  for (const entry of value) {
    if (!entry || typeof entry.prop !== "string" || !/^[-a-z][-\w]*$/i.test(entry.prop) || typeof entry.value !== "string")
      return "expected literal CSS property names and string values";
    if (/^(?:src|font-display|font-weight|font-style)$/i.test(entry.prop))
      return `${entry.prop} is set by the local font loader, not by declarations`;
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
  for (const file of new Set(paths)) {
    const text = files.read(file);
    if (!/["'](next\/font\/(google|local)|geist\/font\/(sans|mono))["']/.test(text)) continue;
    const root = parse({ text, path: file }).root();
    const loaders = new Map<string, { family: string | null; kind: "google" | "local" }>();
    for (const binding of findNextImports(root)) {
      if (binding.typeOnly) continue;
      const { module, imported, local } = binding;
      if (module === "next/font/local" && imported === "default") {
        loaders.set(local, { family: null, kind: "local" });
      } else if (module === "next/font/google" && imported !== "*" && imported !== "default") {
        googleExports.add(imported);
        loaders.set(local, { family: familyOf(imported), kind: "google" });
      }
    }
    for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
      const source = statement.field("source")?.text().slice(1, -1);
      if (source === "next/font/local") {
        const name = statement.field("source") && statement.children().find(c => c.kind() === "import_clause")?.children().find(c => c.kind() === "identifier");
        if (!name) flagged.push({ file, line: statement.range().start.line + 1, why: "next/font/local imported without a default import the migration follows, so fonts.css has no rule for its fonts' classes" });
      } else if (source === "next/font/google") {
        if (statement.find({ rule: { kind: "namespace_import" } })) {
          flagged.push({ file, line: statement.range().start.line + 1, why: "next/font/google namespace imports do not identify a font loader statically" });
        }
      } else if (source === "geist/font/sans" || source === "geist/font/mono") {
        const mono = source.endsWith("mono");
        calls.push({ file, line: statement.range().start.line + 1, family: mono ? "Geist Mono" : "Geist",
          options: { variable: mono ? "--font-geist-mono" : "--font-geist-sans" }, kind: geistFiles ? "geist" : "geist-fallback" });
      }
    }
    if (!loaders.size) continue;
    for (const call of root.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "identifier" } } })) {
      const loader = loaders.get(call.field("function")!.text());
      if (!loader) continue;
      const declaration = call.parent();
      const statement = declaration?.parent();
      const outer = statement?.parent();
      const line = call.range().start.line + 1;
      if (declaration?.kind() !== "variable_declarator" ||
          !(outer?.kind() === "program" || (outer?.kind() === "export_statement" && outer.parent()?.kind() === "program"))) {
        flagged.push({ file, line, why: "Next font calls must be assigned to a variable at module scope" });
        continue;
      }
      const arg = call.field("arguments")?.children().find((c) => c.isNamed() && c.kind() !== "comment");
      const binding = declaration.field("name")?.text() ?? "font";
      if (loader.kind === "local" && arg?.kind() === "object") {
        const descriptorKey = (key: SgNode | null) => key?.kind() === "string" ? stringLiteral(key.text()) : key?.text();
        const descriptors = arg.children().filter(member =>
          (member.kind() === "pair" && descriptorKey(member.field("key")) === "declarations") ||
          (member.kind() === "shorthand_property_identifier" && member.text() === "declarations")).at(-1);
        if (descriptors) {
          const value = descriptors.field("value");
          const problem = declarationsProblem(value ? literal(value) : undefined);
          if (problem) {
            flagged.push({ file, line, why: `next/font/local ${binding}: cannot preserve declarations (${problem}); no @font-face was emitted for this call` });
            continue;
          }
        }
      }
      const options = arg ? literal(arg) : {};
      if (!options || typeof options !== "object" || Array.isArray(options)) {
        const name = loader.kind === "local" ? `next/font/local ${binding}: ` : "";
        flagged.push({ file, line, why: `${name}font options aren't literals, so fonts.css has no rule for this font's classes` });
        continue;
      }
      const fontOptions = options as FontOptions;
      if (loader.kind === "local") {
        const { sources, problems } = localSources(file, fontOptions);
        for (const why of problems) flagged.push({ file, line, why });
        calls.push({ file, line, family: null, options: fontOptions, sources, kind: "local" });
        continue;
      }
      const problem = googleFontOptionsProblem(options as Record<string, unknown>);
      if (problem || !googleFontUrl(loader.family!, fontOptions)) {
        flagged.push({ file, line, why: `${loader.family}: unsupported Google font options (${problem ?? "the model cannot determine the requested weights or axes"}); there is no downloaded face for this call. Use supported literal options or bundle a local font` });
        continue;
      }
      calls.push({ file, line, family: loader.family, options: fontOptions, kind: loader.kind });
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
    if (resolved === null) {
      problems.push(`font file ${source.path} goes outside the target, so fonts.css has no @font-face for it`);
      continue;
    }
    if (!files.exists(resolved)) {
      problems.push(`font file ${resolved} doesn't exist, so fonts.css has no @font-face for it`);
      continue;
    }
    sources.push(fontFile(source.path, source.weight ?? first(options.weight), source.style ?? first(options.style)));
  }
  return { sources, problems };
}

function fontFile(path: string, weight: string | undefined, style: string | undefined): FontFile {
  return { path, ...(weight === undefined ? {} : { weight }), ...(style === undefined ? {} : { style }) };
}

function resolveFrom(file: string, path: string): string | null {
  const dir = file.split("/").slice(0, -1);
  for (const part of path.split("/")) {
    if (part === "..") {
      if (!dir.length) return null;
      dir.pop();
    }
    else if (part !== ".") dir.push(part);
  }
  return dir.join("/");
}
