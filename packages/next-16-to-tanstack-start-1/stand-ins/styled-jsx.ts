// Next.js compiles `<style jsx>` and `styled-jsx/css` templates with its built-in SWC transform. This runs the
// same transform, as styled-jsx's SWC plugin, on the modules that use them, before the other plugins see them, so
// the class names and the rules are the ones Next.js wrote. The styled-jsx package is the runtime it imports.
// @swc/core and the plugin are pinned: a plugin is built against one range of @swc/core.
import { createRequire } from "node:module";
import { join } from "node:path";
import { transform } from "@swc/core";
import type { Plugin } from "vite";

// Deliberately wide: a file it takes in without a block comes back from the compiler as it was.
const USES_STYLED_JSX = /<style\s[\s\S]*?\bjsx\b|["']styled-jsx\/css["']/;
const SWC_PLUGIN = createRequire(import.meta.url).resolve("@swc/plugin-styled-jsx");
// Next.js's default browserslist, read by the plugin only with next.config's useLightningcss.
const BROWSERS = { chrome: "111", edge: "111", firefox: "111", safari: "16.4" };

export function styledJsx({ useLightningcss = false }: { useLightningcss?: boolean } = {}): Plugin {
  let cacheRoot = "node_modules/.cache/swc";
  return {
    name: "next-to-start:styled-jsx",
    enforce: "pre",
    // One copy of the runtime, found from the app also for a workspace package's components.
    // Without it the compiler keeps its plugin cache in a .swc folder in the app.
    configResolved(resolved) {
      cacheRoot = join(resolved.root, "node_modules/.cache/swc");
    },
    config: () => ({
      resolve: { dedupe: ["styled-jsx"] },
      optimizeDeps: { include: ["styled-jsx/style"] },
    }),
    async transform(code, id) {
      const path = id.split("?")[0] ?? id;
      if (!/\.[cm]?[jt]sx?$/.test(path) || !USES_STYLED_JSX.test(code)) return;
      const result = await transform(code, {
        filename: path,
        swcrc: false,
        configFile: false,
        sourceMaps: true,
        jsc: {
          target: "esnext",
          preserveAllComments: true,
          parser: /\.[cm]?tsx?$/.test(path)
            ? { syntax: "typescript", tsx: path.endsWith("x"), decorators: true }
            : { syntax: "ecmascript", jsx: true, decorators: true },
          transform: { react: { runtime: "preserve" } },
          experimental: { cacheRoot, plugins: [[SWC_PLUGIN, { useLightningcss, browsers: BROWSERS }]] },
        },
      });
      return { code: result.code, map: result.map ?? null };
    },
  };
}
