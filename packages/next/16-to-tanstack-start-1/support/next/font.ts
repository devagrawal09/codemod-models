// next/font loaders. Written by the Next.js to TanStack Start codemod: these hand back the family
// the call sites use, and each font's @font-face rule has to be added to the app's CSS by hand.
export interface NextFont {
  className: string;
  variable: string;
  style: { fontFamily: string; fontWeight?: number; fontStyle?: string };
}

export function localFont(options: { variable?: string; family?: string; fallback?: string[] } & Record<string, unknown>): NextFont {
  const family = [options.family ?? options.variable?.replace(/^--/, "") ?? "local-font", ...(options.fallback ?? [])].map((f) => (/[\s-]/.test(f) ? `"${f}"` : f)).join(", ");
  return { className: "", variable: "", style: { fontFamily: family } };
}

export default localFont;
