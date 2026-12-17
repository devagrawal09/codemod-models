// next.config, as the built server uses it, fixed when the app builds. Written by the Next.js to TanStack Start
// codemod. Next.js runs headers(), redirects() and rewrites() at `next build` and bakes their results into its routes
// manifest; its standalone server never evaluates the config again. This plugin does the same for the migrated
// app: when the build (or the dev server) starts, it evaluates app.config's runtime options once, keeps their plain
// data, and serves it as the module `virtual:next-to-start/config`, which src/server.ts and the base-path middleware
// import. No config code runs in the built server, and a config function that throws fails the build, named.
import type { Plugin } from "vite";

import type { NextConfig } from "./next/request";

const ID = "virtual:next-to-start/config";
const RESOLVED = `\0${ID}`;
/** What the server reads from the config: plain options, and the three functions Next.js calls at build. */
const OPTIONS = ["basePath", "trailingSlash", "skipTrailingSlashRedirect"] as const;
const FUNCTIONS = ["headers", "redirects", "rewrites"] as const;

/** The config's runtime options as plain data: the three functions' results, evaluated now. */
export async function bakeNextConfig(config: NextConfig): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const key of OPTIONS) if (config[key] !== undefined) out[key] = config[key];
  for (const name of FUNCTIONS) {
    const fn: unknown = config[name];
    if (fn === undefined) continue;
    if (typeof fn !== "function") throw new Error(`next.config's ${name} isn't a function (Next.js calls it when the app builds)`);
    try {
      out[name] = await (fn as () => unknown)();
    } catch (error) {
      throw new Error(`next.config's ${name}() failed when the app builds: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
  }
  // Plain data, as Next.js's routes manifest holds it.
  return JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
}

/** The module the server imports: the baked data, with the three functions returning it as Next.js's would. */
export function bakedModule(data: Record<string, unknown>): string {
  const functions = FUNCTIONS.filter((name) => name in data).map((name) => `${name}: async () => data[${JSON.stringify(name)}]`);
  return `const data = ${JSON.stringify(data)};\nexport default { ...data${functions.map((fn) => `, ${fn}`).join("")} };\n`;
}

/** The Vite plugin: `load` is app.config's runtime module (`() => import("./app.config")`), evaluated once. */
export function nextConfigAtBuild(load: () => Promise<{ default: NextConfig }>): Plugin {
  let baked: Promise<string> | undefined;
  const source = () => (baked ??= load().then(({ default: config }) => bakeNextConfig(config)).then(bakedModule));
  return {
    name: "next-to-start:next-config-at-build",
    async buildStart() {
      await source();
    },
    resolveId(id) {
      return id === ID ? RESOLVED : undefined;
    },
    async load(id) {
      return id === RESOLVED ? source() : undefined;
    },
  };
}
