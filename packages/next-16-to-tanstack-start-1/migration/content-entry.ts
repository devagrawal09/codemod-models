// Inspect the installed ESM entry as text, never loading the wrapper or app config.
export type FumadocsViteEntry = "named" | "legacy-default" | "unverified";
export const FUMADOCS_VITE_ENTRY = String.raw`
import {readFileSync, statSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, join} from "node:path";
let result = "unverified";
try {
  const path = fileURLToPath(import.meta.resolve("fumadocs-mdx/vite"));
  let dir = dirname(path), version;
  for (let i=0;i<8;i++) {
    try {
      const pkg = JSON.parse(readFileSync(join(dir,"package.json"),"utf8"));
      if (pkg.name === "fumadocs-mdx") { version = pkg.version; break; }
    } catch {}
    if (dirname(dir) === dir) break;
    dir = dirname(dir);
  }
  if (/^(?:15|16)\.\d+\.\d+$/.test(version ?? "") && statSync(path).size < 256*1024) {
    const source = readFileSync(path,"utf8");
    // Known release artifacts end their Vite entry with explicit local ESM exports.
    // Do not guess through CJS, barrels, conditional exports without an import
    // entry, or new contract/version shapes that were not tested.
    const names = source.match(/(?:^|\n)export \{([^{}]*)\};\s*(?:\/\/[^\n]*)?\s*$/)?.[1]
      ?.split(",").map(s=>s.trim()) ?? [];
    if (names.includes("fumadocsMdx") && /^function fumadocsMdx\(options\)/m.test(source)) result = "named";
    else if (version.startsWith("15.") && names.includes("mdx as default") &&
      (/^async function mdx\(config, pluginOptions = \{\}\)/m.test(source) ||
       /^function mdx\(forcedConfig, pluginOptions = \{\}\)/m.test(source))) result = "legacy-default";
  }
} catch {}
console.log(result);
`;
