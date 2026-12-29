// What next/font/google asks Google Fonts for: the stylesheet URL Next.js builds for one font call
// (dist/compiled/@next/font/dist/google: validate-google-font-function-call, get-font-axes and
// get-google-fonts-url). Next.js downloads it and its files as it builds, and serves them itself.

import type { FontOptions } from "./fonts.ts";
import { ITALIC_ONLY_FONTS, VARIABLE_FONT_AXES } from "./google-font-data.ts";

const unique = (value: string | string[] | undefined) => (value ? [...new Set([value].flat().map(String))] : []);
const DISPLAYS = new Set(["auto", "block", "swap", "fallback", "optional"]);
const GOOGLE_OPTIONS = new Set(["weight", "style", "display", "preload", "axes", "fallback", "adjustFontFallback", "variable", "subsets"]);
const entries = (value: unknown, valid: (item: string) => boolean, single = false) =>
  (Array.isArray(value) ? value : single ? [value] : [null]).every(item => typeof item === "string" && valid(item));

/** Reject options whose shape or spelling the URL builder and emitted CSS cannot preserve. */
export function googleFontOptionsProblem(options: Record<string, unknown>): string | null {
  for (const key of Object.keys(options)) if (!GOOGLE_OPTIONS.has(key)) return `\`${key}\` is not a supported Google font option`;
  for (const [key, value] of Object.entries(options)) {
    switch (key) {
      case "weight":
        if (!entries(value, weight => /^(?:variable|[1-9]\d{0,2}|1000)$/.test(weight), true)) return "`weight` needs a font weight or a list of weights";
        if (Array.isArray(value) && value.includes("variable") && value.some(weight => weight !== "variable"))
          return '`weight: "variable"` cannot be combined with fixed weights';
        break;
      case "style":
        if (!entries(value, style => style === "normal" || style === "italic", true)) return "`style` needs normal or italic";
        break;
      case "display":
        if (typeof value !== "string" || !DISPLAYS.has(value)) return "`display` is not a Google Fonts display value";
        break;
      case "preload":
      case "adjustFontFallback":
        if (typeof value !== "boolean") return `\`${key}\` must be a boolean`;
        break;
      case "axes":
        if (!entries(value, axis => /^[A-Za-z][A-Za-z0-9]{3}$/.test(axis))) return "`axes` needs an array of four-character axis tags";
        break;
      case "subsets":
        if (!entries(value, subset => /^[a-z0-9-]+$/.test(subset))) return "`subsets` needs a list of Google Fonts subset names";
        break;
      case "variable":
        if (typeof value !== "string" || !/^--[\w-]+$/.test(value)) return "`variable` must be a CSS custom property name";
        break;
      case "fallback":
        if (!entries(value, family => /^[\p{L}\p{N}_ -]+$/u.test(family) && family.trim() === family))
          return "`fallback` needs a list of plain font family names";
        break;
    }
  }
  return null;
}

/** Google sorts variants by ital, then weight. */
function byVariant(a: string, b: string): number {
  const [first, second] = [a.split(","), b.split(",")];
  if (first.length > 1 && second.length > 1 && first[0] === second[0]) return parseInt(first[1]!) - parseInt(second[1]!);
  return parseInt(first[0]!) - parseInt(second[0]!);
}

/**
 * The css2 URL for one next/font/google call of `family` ("Geist Mono"). Null when the call names no
 * weight (or an axis) and `family` isn't a variable font this data knows: what to ask for isn't known.
 */
export function googleFontUrl(family: string, options: FontOptions = {}): string | null {
  if (!/^[A-Za-z0-9][A-Za-z0-9 ]*$/.test(family) || googleFontOptionsProblem({ ...options })) return null;
  const weights = unique(options.weight);
  const variable = !weights.length || weights[0] === "variable";
  const styles = unique(options.style);
  if (!styles.length) styles.push(ITALIC_ONLY_FONTS.includes(family) ? "italic" : "normal");
  const ital = styles.includes("italic") ? [...(styles.includes("normal") ? ["0"] : []), "1"] : undefined;
  let weightValues: string[] = weights;
  const extra: [string, string][] = [];
  if (variable) {
    const data = VARIABLE_FONT_AXES[family];
    if (!data) return null;
    const axes = data.split(",").map((axis) => axis.split(" ") as [string, string, string]);
    if (options.axes?.some((tag) => tag === "wght" || !axes.some(([known]) => known === tag))) return null;
    weightValues = [];
    for (const [tag, min, max] of axes) {
      if (tag === "wght") weightValues = [`${min}..${max}`];
      else if (options.axes?.includes(tag)) extra.push([tag, `${min}..${max}`]);
    }
  } else if (options.axes) return null;
  const variants: [string, string][][] = [];
  for (const weight of weightValues) {
    if (!ital) variants.push([["wght", weight], ...extra]);
    else for (const value of ital) variants.push([["ital", value], ["wght", weight], ...extra]);
  }
  // A variable font without a weight axis: only the axes the call asked for.
  if (!weightValues.length && extra.length) variants.push([...extra]);
  // The API wants the axes in order, lowercase tags first.
  if (extra.length) {
    const lower = (tag: string) => tag.charCodeAt(0) > 96;
    for (const variant of variants) variant.sort(([a], [b]) => (lower(a) !== lower(b) ? (lower(a) ? -1 : 1) : a > b ? 1 : -1));
  }
  const query = variants.length
    ? `:${variants[0]!.map(([tag]) => tag).join(",")}@${variants.map((variant) => variant.map(([, value]) => value).join(",")).sort(byVariant).join(";")}`
    : "";
  return `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}${query}&display=${options.display ?? "swap"}`;
}
