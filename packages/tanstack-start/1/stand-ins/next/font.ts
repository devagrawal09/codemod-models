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

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const list = (value: string | string[] | undefined) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-\w+|emoji|math|fangsong|inherit)$/;
const quote = (family: string) => (GENERIC.test(family) || /^[A-Za-z][\w-]*$/.test(family) ? family : `"${family}"`);

/** The family a next/font/local call declares: its first file's name (Next.js derives one too). */
export function localFamily(options: Pick<FontOptions, "src" | "family">): string {
  if (options.family) return options.family;
  const first = typeof options.src === "string" ? options.src : options.src?.[0]?.path ?? "local";
  return `nf ${(first.split("/").at(-1) ?? first).replace(/\.[^.]+$/, "")}`;
}

/** The words of a family name: `nf GeistMono-Variable` is nf, geist, mono, variable. */
const words = (family: string) =>
  family
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/**
 * The generic family after a font with no `fallback`, from whole words of its name: "Mono" or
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
export function fontParts(family: string, options: FontOptions = {}) {
  const weights = list(options.weight).filter((w) => w !== "variable");
  const styles = list(options.style);
  const key = slug([family, weights.length === 1 ? weights[0] : "", styles.length === 1 ? styles[0] : ""].filter(Boolean).join(" "));
  return {
    family,
    stack: [quote(family), ...(options.fallback ?? genericFallback(family)).map(quote)].join(", "),
    className: `__nf_${key}`,
    variableClass: options.variable ? `__nfv_${slug(`${options.variable} ${family}`)}` : "",
    variable: options.variable,
    weight: weights.length === 1 ? Number(weights[0]) : undefined,
    style: styles.length === 1 ? styles[0] : undefined,
  };
}

export function nextFont(family: string, options: FontOptions = {}): NextFont {
  const parts = fontParts(family, options);
  return {
    className: parts.className,
    variable: parts.variableClass,
    style: { fontFamily: parts.stack, ...(parts.weight ? { fontWeight: parts.weight } : {}), ...(parts.style ? { fontStyle: parts.style } : {}) },
  };
}

export function localFont(options: FontOptions): NextFont {
  return nextFont(localFamily(options), options);
}

export default localFont;
