// The root layout's next/font/google preload links. vite.config's googleFonts plugin (./google-fonts.ts)
// fills this in with the files it downloads; anything else that loads the module, such as Vitest, gets none.
// Written by the Next.js to TanStack Start codemod.
export const googleFontPreloads: { rel: string; href: string; as: string; type: string; crossOrigin: "anonymous" }[] = [];
