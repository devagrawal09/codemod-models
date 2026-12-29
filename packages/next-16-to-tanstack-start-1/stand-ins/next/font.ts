// next/font without Next.js's font loader. Written by the Next.js to TanStack Start codemod: a font
// call hands back class names derived from its family and options, and src/start/next/fonts.css
// (written by the codemod from the app's font calls) declares those classes and the faces.
export interface NextFont {
  className: string;
  variable: string;
  style: { fontFamily: string; fontWeight?: number; fontStyle?: string };
}

export type FontSource = string | { path: string; weight?: string; style?: string }[];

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
  /** Not Next.js's: a family name to use in place of the one derived from src. */
  family?: string;
}

// Replaced at emission if the target already uses this namespace.
const FONT_CLASS_NAMESPACE = "next-to-start-font";

// Escape punctuation, case, and the escape marker itself. Fixed-width UTF-16 escapes
// and an empty marker keep distinct names distinct without relying on a lossy slug or hash.
const classPart = (text: string) =>
  text.replace(/[^a-y0-9]/g, (char) => `z${char.charCodeAt(0).toString(16).padStart(4, "0")}`) || "z";

const list = (value: string | string[] | undefined) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-\w+|emoji|math|fangsong|inherit)$/;
const quote = (family: string) => (GENERIC.test(family) || /^[A-Za-z][\w-]*$/.test(family) ? family : `"${family}"`);

/** Keep registrations with different descriptors apart even when they read the same files. */
export function localFamily(options: FontOptions): string {
  if (options.family) return options.family;
  const declarations = Array.isArray(options.declarations)
    ? options.declarations.filter(entry => typeof entry?.prop === "string" && typeof entry.value === "string")
    : [];
  const explicit = declarations.find(({ prop }) => prop === "font-family");
  if (explicit) return explicit.value.replace(/['"]/g, "");
  const first = typeof options.src === "string" ? options.src : options.src?.[0]?.path ?? "local";
  const name = `nf ${(first.split("/").at(-1) ?? first).replace(/\.[^.]+$/, "")}`;
  if (!declarations.length && options.adjustFontFallback !== "Times New Roman") return name;
  const descriptors = JSON.stringify([
    typeof options.src === "string" ? options.src : options.src?.map(({ path, weight, style }) => [path, weight, style]),
    options.display ?? "swap", options.weight, options.style, options.adjustFontFallback === "Times New Roman",
    declarations.length ? declarations.map(({ prop, value }) => [prop, value]) : undefined,
  ]);
  // BigInt literals require an ES2020 TS target even with ESNext libs.
  const prime = BigInt("0x100000001b3");
  const mask = BigInt("0xffffffffffffffff");
  let hash = BigInt("0xcbf29ce484222325");
  for (let i = 0; i < descriptors.length; i++)
    hash = ((hash ^ BigInt(descriptors.charCodeAt(i))) * prime) & mask;
  return `${name} ${hash.toString(36)}`;
}

/** The words of a family name: `nf GeistMono-Variable` is nf, geist, mono, variable. */
const words = (family: string) =>
  family
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/**
 * The generic family after a nonlocal font with no `fallback`, from whole words of its name: "Mono" or
 * "Code" (Fira Code, Source Code Pro) is monospace, so "Codemod Sans" isn't; "Serif" (not "Sans
 * Serif") and a few serif families are serif; the rest sans-serif.
 */
function genericFallback(family: string): string[] {
  const name = words(family);
  const has = (word: string) => name.includes(word);
  if (has("mono") || has("monospace") || has("monospaced") || (has("code") && !has("sans") && !has("serif"))) return ["ui-monospace", "monospace"];
  if (!has("sans") && (has("serif") || ["playfair", "lora", "merriweather"].some(has))) return ["serif"];
  return ["system-ui", "sans-serif"];
}

/** The class names, CSS variable and font-family stack a font call stands for; fonts.css is written from the same. */
export function fontParts(family: string, options: FontOptions = {}, namespace = FONT_CLASS_NAMESPACE, local = false) {
  const weights = list(options.weight).filter((w) => w !== "variable");
  const styles = list(options.style);
  const single = typeof options.src === "string"
    ? { weight: weights[0], style: styles[0] }
    : options.src?.length === 1 ? options.src[0] : undefined;
  const fixed = (value: string | undefined) => value && !value.trim().includes(" ") ? value : undefined;
  const weight = local ? fixed(single?.weight) : weights.length === 1 ? Number(weights[0]) : undefined;
  const style = local ? fixed(single?.style) : styles.length === 1 ? styles[0] : undefined;
  const localFallback = local && options.adjustFontFallback !== false ? `${family} Fallback` : undefined;
  const fallback = options.fallback ?? (local ? [] : genericFallback(family));
  const names = localFallback ? [family, localFallback] : [family];
  const stack = (local ? [...names.map(name => JSON.stringify(name)), ...fallback] : [...names, ...fallback].map(quote)).join(", ");
  const families = [...names, ...fallback];
  const key = (parts: string[]) => parts.map(classPart).join("-");
  return {
    family,
    stack,
    className: `${namespace}-class-${key([String(weight || ""), String(style || ""), ...families])}`,
    variableClass: options.variable ? `${namespace}-variable-${key([String(options.variable), ...families])}` : "",
    variable: options.variable,
    weight,
    style,
  };
}

export function nextFont(family: string, options: FontOptions = {}): NextFont {
  return fontResult(fontParts(family, options));
}

function fontResult(parts: ReturnType<typeof fontParts>): NextFont {
  const weight = Number(parts.weight);
  return {
    className: parts.className,
    variable: parts.variableClass,
    style: { fontFamily: parts.stack, ...(!Number.isNaN(weight) ? { fontWeight: weight } : {}), ...(parts.style ? { fontStyle: parts.style } : {}) },
  };
}

export function localFont(options: FontOptions): NextFont {
  return fontResult(fontParts(localFamily(options), options, FONT_CLASS_NAMESPACE, true));
}

export default localFont;
