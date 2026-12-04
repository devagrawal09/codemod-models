// The app's build setup: next.config becomes app.config (what still runs per request) plus
// vite.config.ts; package.json, tsconfig.json, src/router.tsx and src/server.ts follow.
import type { SgNode } from "codemod/ast-grep";

import { NEXT_SERVER_EXTERNALS } from "./next-externals.ts";

/** Pinned target versions (TanStack Start 1.170.0 still names the validator `.validator()`). */
export const VERSIONS = {
  dependencies: {
    "@tanstack/react-start": "1.170.0",
    "@tanstack/react-router": "1.170.46",
    "@tanstack/react-router-ssr-query": "1.167.3",
    "@tanstack/react-query": "5.108.4",
    // Start's server components need React 19.
    react: "19.2.7",
    "react-dom": "19.2.7",
    // The version Next.js 16.4 bundles as next/og; 1.0.2 and later can't load in plain Node ESM.
    "@vercel/og": "1.0.1",
  },
  devDependencies: {
    vite: "8.4.1",
    "@vitejs/plugin-rsc": "0.5.41",
    "@vitejs/plugin-react": "6.3.0",
    nitro: "3.0.261103-rc",
    "@tanstack/router-cli": "1.168.1",
  },
  /** Only when the app already lists them: React 19's types. */
  reactTypes: { "@types/react": "^19.2.0", "@types/react-dom": "^19.2.0" },
  /** Only when the app already lists it: tsconfig's "bundler" module resolution needs TypeScript 5. */
  typescript: { typescript: "^5.9.3" },
  reactCompiler: { "babel-plugin-react-compiler": "1.0.0", "@rolldown/plugin-babel": "0.3.2", "@babel/core": "7.29.16" },
  svgr: { "vite-plugin-svgr": "5.2.0" },
  lingui: { "@lingui/vite-plugin": "5.9.5", "@lingui/babel-plugin-lingui-macro": "5.9.5", "@rolldown/plugin-babel": "0.3.2", "@babel/core": "7.29.16" },
} as const;

/** What to use in place of common next.config plugins, which the migration drops. */
const PLUGIN_NOTES: Record<string, string> = {
  withContentlayer: "it ran Contentlayer inside next build; run `NODE_ENV=production contentlayer build` before `vite build` (otherwise MDX compiles for React's dev runtime, which server components can't run)",
  withBundleAnalyzer: "Next.js's bundle analyzer; rollup-plugin-visualizer does the same for Vite",
  withSentryConfig: "Sentry's Next.js build plugin; @sentry/vite-plugin uploads source maps for Vite",
  withMDX: "@next/mdx compiled .mdx pages; @mdx-js/rollup does it for Vite",
  withPWA: "next-pwa generated the service worker; vite-plugin-pwa does it for Vite",
  withAxiom: "Axiom's Next.js plugin; its rewrites need routes of their own",
};

/** next.config options that only Next.js reads; they are dropped, with why. */
const DROPPED: Record<string, string> = {
  output: "nitro builds the server (.output/)",
  turbopack: "Vite resolves modules; browser stubs for Node built-ins are Vite's default",
  webpack: "Vite builds the app",
  images: "next/image becomes a plain <img>; there is no image optimizer",
  experimental: "Next.js experiments",
  typescript: "type checking runs as its own script",
  eslint: "lint runs as its own script",
  outputFileTracingIncludes: "nitro bundles the server; files read at runtime must be server assets",
  outputFileTracingRoot: "nitro bundles the server",
  agentRules: "Next.js dev scaffolding",
  poweredByHeader: "TanStack Start sends no x-powered-by header",
  productionBrowserSourceMaps: "Vite's build.sourcemap defaults to off",
  compress: "the host compresses responses",
  generateEtags: "Next.js only",
  devIndicators: "Next.js only",
  logging: "Next.js only",
  cacheComponents: "Next.js caching",
  cacheLife: "Next.js caching",
  staticPageGenerationTimeout: "Next.js only",
};

/** Options src/server.ts and vite.config.ts read from app.config at runtime and build time. */
/**
 * next.config plugins kept around the exported config, by the package they come from: what they add
 * is read from app.config. next-intl's adds the `next-intl/config` alias to the app's request config.
 */
const KEPT_PLUGINS = new Set(["next-intl/plugin"]);

const KEPT = new Set([
  "headers", "redirects", "rewrites", "basePath", "trailingSlash", "env",
  "transpilePackages", "serverExternalPackages", "allowedDevOrigins", "reactCompiler", "reactStrictMode",
]);

export interface ConfigFacts {
  lingui: boolean;
  /**
   * The @tailwindcss/postcss range the app's PostCSS config runs, or null. Its Vite plugin compiles the
   * CSS before Vite inlines @imports, so `@plugin` in a shared package's stylesheet resolves from there.
   */
  tailwind?: string | null;
  reactCompiler: boolean;
  /** next.config runs @svgr/webpack: an `.svg` import is a React component. */
  svgr?: boolean;
  workflow: boolean;
  dropped: { key: string; why: string }[];
  unknown: string[];
}

interface TextEdit {
  start: number;
  end: number;
  text: string;
}

function applyText(text: string, edits: TextEdit[]): string {
  let out = text;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  return out;
}

/** A node's range as indexes into its file's text: jssg counts UTF-8 bytes, JavaScript strings count UTF-16 units. */
function range(node: SgNode): { start: number; end: number } {
  const text = node.getRoot().root().text();
  return { start: stringIndex(text, node.range().start.index), end: stringIndex(text, node.range().end.index) };
}

function stringIndex(text: string, byteIndex: number): number {
  if (!/[^\x00-\x7f]/.test(text)) return byteIndex;
  let bytes = 0;
  let i = 0;
  while (i < text.length && bytes < byteIndex) {
    const code = text.codePointAt(i)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    i += code >= 0x10000 ? 2 : 1;
  }
  return i;
}

function keyOf(pair: SgNode): string {
  const key = pair.kind() === "shorthand_property_identifier" ? pair : (pair.field("key") ?? pair.field("name"));
  return key?.text().replace(/^["']|["']$/g, "") ?? "";
}

export interface MigratedConfig {
  appConfig: string;
  /** Top-level statements that only make sense at build time (they read import.meta.url), with the imports they use. */
  buildStatements: string[];
  buildImports: string[];
  facts: ConfigFacts;
}

/**
 * next.config's text, given the config object (from the Next.js model's configOf), as app.config.ts:
 * Next-only options dropped, wrappers unwrapped, build-time statements moved out.
 */
export function migrateNextConfig(root: SgNode, configObject: SgNode, wrappers: string[], supportImport: string): MigratedConfig {
  const text = root.text();
  const edits: TextEdit[] = [];
  const facts: ConfigFacts = { lingui: false, reactCompiler: false, workflow: wrappers.includes("withWorkflow"), dropped: [], unknown: [] };

  const pairs = configObject.children().filter((c) => ["pair", "method_definition", "shorthand_property_identifier"].includes(c.kind()));
  const kept: string[] = [];
  for (const pair of pairs) {
    const key = keyOf(pair);
    if (key === "reactCompiler") facts.reactCompiler = true;
    if (key === "experimental" && /@lingui\/swc-plugin/.test(pair.text())) facts.lingui = true;
    if (key === "turbopack" && /@lingui\/loader/.test(pair.text())) facts.lingui = true;
    if ((key === "turbopack" || key === "webpack") && /@svgr\/webpack/.test(pair.text())) facts.svgr = true;
    if (KEPT.has(key)) kept.push(pair.text());
    else if (DROPPED[key]) facts.dropped.push({ key, why: DROPPED[key] });
    else facts.unknown.push(key);
  }
  const objectEdit = { ...range(configObject), text: kept.length ? `{\n  ${kept.join(",\n  ")},\n}` : "{}" };
  edits.push(objectEdit);

  // `export default withWorkflow(config)` → `export default config`; also through a variable holding the
  // wrapped config, and a conditional whose branches wrap the same config differently. A kept plugin
  // (KEPT_PLUGINS) is applied again around the unwrapped config.
  const keptNames = new Set(
    root.findAll({ rule: { kind: "import_statement" } })
      .filter((statement) => KEPT_PLUGINS.has(statement.field("source")?.text().slice(1, -1) ?? ""))
      .flatMap((statement) => statement.findAll({ rule: { kind: "identifier", inside: { kind: "import_clause", stopBy: "end" } } }).map((id) => id.text())),
  );
  // `const withNextIntl = createNextIntlPlugin();`
  for (const declarator of root.findAll({ rule: { kind: "variable_declarator", has: { field: "value", kind: "call_expression" } } })) {
    if (keptNames.has(/^[\w$]+/.exec(declarator.field("value")!.text())?.[0] ?? "")) keptNames.add(declarator.field("name")!.text());
  }
  const keptPlugins: string[] = [];
  const unwrap = (node: SgNode | null): SgNode | null => {
    for (let guard = 0; node && guard < 20; guard++) {
      if (node.kind() === "call_expression" && wrappers.includes(node.field("function")!.text())) {
        const callee = node.field("function")!.text();
        if (keptNames.has(/^[\w$]+/.exec(callee)?.[0] ?? "") && !keptPlugins.includes(callee)) keptPlugins.push(callee);
        node = node.field("arguments")?.children().find((c) => c.isNamed()) ?? null;
      } else if (node.kind() === "ternary_expression") {
        const [a, b] = [unwrap(node.field("consequence")), unwrap(node.field("alternative"))];
        return a && b && a.text() === b.text() ? a : node;
      } else if (node.kind() === "identifier") {
        const value = topLevelValue(root, node.text());
        if (!value || value.kind() === "object" || unwrap(value)?.text() === value.text()) return node;
        node = value;
      } else return node;
    }
    return node;
  };
  for (const child of root.children()) {
    let exported: SgNode | null = null;
    if (child.kind() === "export_statement" && child.children().some((c) => c.kind() === "default")) {
      exported = child.field("value") ?? child.field("declaration");
    } else {
      // app.config.ts is a module: `module.exports = config` → `export default config`.
      const assignment = child.kind() === "expression_statement" ? child.child(0) : null;
      if (assignment?.kind() !== "assignment_expression" || assignment.field("left")?.text() !== "module.exports") continue;
      exported = assignment.field("right");
      const left = range(assignment.field("left")!);
      edits.push({ start: left.start, end: range(exported!).start, text: "export default " });
    }
    const value = unwrap(exported);
    if (value && exported && value.text() !== exported.text()) {
      // `export default plugin()({ ... })`: the config object's edit goes inside this one.
      const at = range(value);
      let inner = value.text();
      if (objectEdit.start >= at.start && objectEdit.end <= at.end) {
        inner = inner.slice(0, objectEdit.start - at.start) + objectEdit.text + inner.slice(objectEdit.end - at.start);
        edits.splice(edits.indexOf(objectEdit), 1);
      }
      edits.push({ ...range(exported), text: keptPlugins.reduceRight((wrapped, plugin) => `${plugin}(${wrapped})`, inner) });
    }
  }

  // A plugin that isn't kept is gone; what it added to the build has to come from somewhere else.
  for (const wrapper of wrappers) {
    if (wrapper === "withWorkflow" || keptPlugins.includes(wrapper)) continue;
    facts.dropped.push({ key: wrapper, why: PLUGIN_NOTES[wrapper] ?? "a Next.js config plugin; whatever it added to the build (a build step, generated files, aliases) needs a Vite plugin or script" });
  }

  // Build-time statements go to vite.config.ts.
  const buildStatements: string[] = [];
  for (const child of root.children()) {
    if (child.kind() === "expression_statement" && /import\.meta\.url/.test(child.text())) {
      const comment = child.prev();
      const withComment = comment?.kind() === "comment" && comment.range().end.line === child.range().start.line - 1 ? comment : null;
      buildStatements.push(withComment ? `${withComment.text()}\n${child.text()}` : child.text());
      edits.push({ start: range(withComment ?? child).start, end: range(child).end, text: "" });
    }
  }

  // The NextConfig type comes from the pipeline module.
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source")?.text().slice(1, -1);
    if (source === "next") edits.push({ ...range(statement), text: `import type { NextConfig } from ${JSON.stringify(supportImport)};` });
    if (KEPT_PLUGINS.has(source ?? "")) continue;
    if (source?.startsWith("next/") || wrappers.some((w) => statement.text().includes(w))) {
      if (source !== "next") edits.push({ ...range(statement), text: "" });
    }
  }

  let appConfig = applyText(text, edits);
  const buildImports = importsUsedBy(root, buildStatements.join("\n"));
  appConfig = dropUnused(appConfig);
  // A package's plugin may look for Turbopack before it adds its aliases; see support/next/turbopack-env.ts.
  const plugins = [...appConfig.matchAll(/^import\s+(?!type\b)[^;]*?from\s*["']([^"'./][^"']*)["']/gm)].some(([, source]) => !source!.startsWith("node:"));
  if (plugins) appConfig = `import ${JSON.stringify(supportImport.replace(/\/request$/, "/turbopack-env"))};\n${appConfig}`;
  return { appConfig: appConfig.replace(/\n{3,}/g, "\n\n"), buildStatements, buildImports, facts };
}

/** The value of the top-level `const name = value`, or null. */
function topLevelValue(root: SgNode, name: string): SgNode | null {
  for (const child of root.children()) {
    if (child.kind() !== "lexical_declaration" && child.kind() !== "variable_declaration") continue;
    for (const declarator of child.children().filter((c) => c.kind() === "variable_declarator")) {
      if (declarator.field("name")?.text() === name) return declarator.field("value");
    }
  }
  return null;
}

/** Import statements of `root` whose bindings `code` uses, rebuilt with only those names. */
function importsUsedBy(root: SgNode, code: string): string[] {
  const out: string[] = [];
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const names = statement.findAll({ rule: { kind: "identifier" } }).map((i) => i.text());
    if (names.some((n) => new RegExp(`\\b${n}\\b`).test(code))) out.push(statement.text());
  }
  return out;
}

/** Removes imports and top-level `const`s that nothing references any more, until none is left. */
function dropUnused(text: string): string {
  for (let pass = 0; pass < 10; pass++) {
    const uses = (name: string) => (text.match(new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}(?![\\w$])`, "g")) ?? []).length;
    let changed = false;
    const lines = text.split("\n");
    // Single-line named imports and single-line consts are what next.config files hold.
    text = text.replace(/^import\s+(type\s+)?\{([^}]*)\}\s+from\s+(["'][^"']+["']);?\n/gm, (all, type: string | undefined, names: string, from: string) => {
      const keep = names.split(",").map((n) => n.trim()).filter(Boolean).filter((n) => uses(n.split(/\s+as\s+/).pop()!) > 1);
      if (keep.length === names.split(",").map((n) => n.trim()).filter(Boolean).length) return all;
      changed = true;
      return keep.length ? `import ${type ?? ""}{ ${keep.join(", ")} } from ${from};\n` : "";
    });
    text = text.replace(/^import\s+([A-Za-z_$][\w$]*)\s+from\s+(["'][^"']+["']);?\n/gm, (all, name: string) => {
      if (uses(name) > 1) return all;
      changed = true;
      return "";
    });
    text = text.replace(/^const\s+([A-Za-z_$][\w$]*)\s*=[^;]*;\n/gm, (all, name: string) => {
      if (name === "config" || uses(name) > 1) return all;
      changed = true;
      return "";
    });
    void lines;
    if (!changed) break;
  }
  return text;
}

export interface ViteConfigInput {
  facts: ConfigFacts;
  buildStatements: string[];
  buildImports: string[];
  /** Specifier → support file (relative to the app), for workspace packages that import next/*. */
  aliases: Record<string, string>;
  /** Specifier → package, for modules Next.js provided that another package replaces (server-only, next/og). */
  packageAliases: Record<string, string>;
  /** tsconfig.json `paths`, which Next.js applies to every file it compiles, workspace packages included. */
  tsconfigPaths: Record<string, string[]>;
  /** Nitro runtime plugins (the migrated instrumentation file). */
  nitroPlugins: string[];
  /** Reads of fonts and images the build inlines, with paths relative to the app. */
  inlinedReads?: { module: string; text: string; file: string; sync: boolean; response?: boolean }[];
  /** More resolve.alias entries (fonts.css's geist font files) and the imports they need. */
  extraAliases?: { imports: string[]; lines: string[] }[];
}

/** resolve.alias entries that point next/* (and next/*.js, which packages built as Node ESM import) at the support modules. */
export function nextAliasLines(aliases: Record<string, string>): string[] {
  return Object.entries(aliases).map(
    ([from, to]) => `      { find: /^${from.replace(/[/.]/g, "\\$&")}(\\.js)?$/, replacement: fileURLToPath(new URL(${JSON.stringify(`./${to}`)}, import.meta.url)) },`,
  );
}

/**
 * An existing vitest config with the same next/* aliases as vite.config.ts, and
 * `inline` (packages that import next/* themselves) run through Vite so the
 * aliases reach them. Null when the config isn't a `defineConfig({ ... })` call
 * this can edit as text.
 */
/** The index of the brace closing the one at `open`, skipping strings and comments; -1 when there is none. */
function matchingBrace(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const char = text[i]!;
    if (char === '"' || char === "'" || char === "`") {
      for (i++; i < text.length && text[i] !== char; i++) if (text[i] === "\\") i++;
    } else if (char === "/" && text[i + 1] === "/") i = text.indexOf("\n", i) === -1 ? text.length : text.indexOf("\n", i);
    else if (char === "/" && text[i + 1] === "*") i = text.indexOf("*/", i) === -1 ? text.length : text.indexOf("*/", i) + 1;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return i;
  }
  return -1;
}

export function migrateVitestConfig(text: string, aliasLines: string[], inline: string[]): string | null {
  if (!/defineConfig\(\s*\{/.test(text) || (inline.length && /\bserver\s*:/.test(text))) return null;
  let out = text;
  const entries = aliasLines.join("\n");
  const objectAlias = /\balias\s*:\s*\{/.exec(out);
  if (/\balias\s*:\s*\[/.test(out)) out = out.replace(/(\balias\s*:\s*\[)[ \t]*\n?/, `$1\n${entries}\n`);
  else if (objectAlias) {
    // An alias object becomes find/replacement entries, first so the app's own aliases still win.
    const open = objectAlias.index + objectAlias[0].length - 1;
    const close = matchingBrace(out, open);
    if (close === -1) return null;
    out = `${out.slice(0, objectAlias.index)}alias: [\n      ...Object.entries(${out.slice(open, close + 1)}).map(([find, replacement]) => ({ find, replacement })),\n${entries}\n    ]${out.slice(close + 1)}`;
  } else if (/\bresolve\s*:\s*\{/.test(out)) out = out.replace(/(\bresolve\s*:\s*\{)[ \t]*\n?/, `$1\n    alias: [\n${entries}\n    ],\n`);
  else if (/\balias\s*:/.test(out)) return null;
  else out = out.replace(/(defineConfig\(\s*\{)[ \t]*\n?/, `$1\n  resolve: {\n    alias: [\n${entries}\n    ],\n  },\n`);
  if (inline.length) {
    const server = `server: { deps: { inline: [${inline.map((name) => JSON.stringify(name)).join(", ")}] } },`;
    if (/\btest\s*:\s*\{/.test(out)) out = out.replace(/(\btest\s*:\s*\{)[ \t]*\n?/, `$1\n    // Packages that import next/* themselves: Vitest loads dependencies outside Vite, past the aliases.\n    ${server}\n`);
    else out = out.replace(/(defineConfig\(\s*\{)[ \t]*\n?/, `$1\n  test: { ${server} },\n`);
  }
  if (!/\bfileURLToPath\b[^\n]*from\s*["'](node:)?url["']/.test(out)) out = `import { fileURLToPath } from "node:url";\n${out}`;
  return out;
}

export function viteConfigText({ facts, buildStatements, buildImports, aliases, packageAliases, tsconfigPaths, nitroPlugins, inlinedReads = [], extraAliases = [] }: ViteConfigInput): string {
  const babelPresets = facts.reactCompiler ? ["reactCompilerPreset((appConfig.reactCompiler === true ? {} : appConfig.reactCompiler) as Parameters<typeof reactCompilerPreset>[0])"] : [];
  const babelPlugins = facts.lingui ? ['"@lingui/babel-plugin-lingui-macro"'] : [];
  const usesBabel = babelPresets.length + babelPlugins.length > 0;
  const imports = [
    `import { existsSync${inlinedReads.length ? ", readFileSync" : ""} } from "node:fs";`,
    'import * as nodePath from "node:path";',
    'import { fileURLToPath, pathToFileURL } from "node:url";',
    'import { defineConfig, type Plugin, type PluginOption } from "vite";',
    'import { tanstackStart } from "@tanstack/react-start/plugin/vite";',
    `import viteReact${facts.reactCompiler ? ", { reactCompilerPreset }" : ""} from "@vitejs/plugin-react";`,
    'import rsc from "@vitejs/plugin-rsc";',
    'import { nitro } from "nitro/vite";',
    ...(usesBabel ? ['import babel from "@rolldown/plugin-babel";'] : []),
    ...(facts.lingui ? ['import { lingui } from "@lingui/vite-plugin";'] : []),
    ...(facts.tailwind ? ['import tailwindcss from "@tailwindcss/vite";'] : []),
    ...(facts.svgr ? ['import svgr from "vite-plugin-svgr";'] : []),
    ...(facts.workflow ? ['import { workflow } from "workflow/vite";'] : []),
    // fileURLToPath is imported above already.
    ...buildImports.filter((i) => !/^import\s*\{\s*fileURLToPath\s*\}\s*from\s*["'](node:)?url["']/.test(i)),
    ...extraAliases.flatMap((a) => a.imports),
    'import appConfig from "./app.config";',
    'import { clientStylesheetNames } from "./src/start/client-stylesheets";',
    'import { devServer } from "./src/start/dev-server";',
  ];
  const plugins = [
    ...(facts.tailwind ? ["tailwindcss()"] : []),
    "packageAliases()",
    // @svgr/webpack made every `.svg` import a component; the plugin's default is `.svg?react` only.
    ...(facts.svgr ? ['svgr({ include: "**/*.svg" })'] : []),
    "sourceModuleUrls()",
    "clientStylesheetNames()",
    ...(inlinedReads.length ? ["inlineAssetReads()"] : []),
    "tanstackStart({ rsc: { enabled: true } })",
    "rsc()",
    // vite dev only: what its module runner needs to run the server's dependencies as the build does.
    '...devServer({ appDir: fileURLToPath(new URL(".", import.meta.url)), replacedModules: Object.keys(replacedModules) })',
    ...(facts.workflow ? ["...workflowOnce()"] : []),
    // wasm: false keeps packages' plain JS entries, as Next.js resolves them (Nitro's "unwasm" condition
    // picks raw .wasm entries that import Emscripten's "env"). fastResponse: false keeps the native Response
    // that Next.js runs with: srvx's replacement drops the status of a response copied with
    // `new Response(res.body, res)` once its headers change, as Hono does, so redirects arrive as 200.
    // With the Workflow SDK, workspaceDir is the app: its transform names workflows from the working directory
    // (workspace packages as `name@version`), but its Nitro builder registers them from workspaceDir, which
    // Nitro sets to the monorepo root (`./packages/...`), so runs started by the app find no workflow.
    `nitro({ wasm: false, features: { fastResponse: false }${facts.workflow ? ', workspaceDir: fileURLToPath(new URL(".", import.meta.url))' : ""}${nitroPlugins.length ? `, plugins: ${JSON.stringify(nitroPlugins.map((p) => `./${p}`))}` : ""} })`,
    "viteReact()",
    ...(usesBabel ? [`babel({ ${babelPresets.length ? `presets: [${babelPresets.join(", ")}], ` : ""}${babelPlugins.length ? `plugins: [${babelPlugins.join(", ")}]` : ""} })`] : []),
    ...(facts.lingui ? ["lingui()"] : []),
  ];
  const alias = nextAliasLines(aliases)
    .concat(pathAliases(tsconfigPaths), extraAliases.flatMap((a) => a.lines))
    .join("\n");
  return `// Written by the Next.js to TanStack Start codemod from next.config.
// First: next.config's own imports (now app.config.ts's) read the .env files' values, as they did under Next.js.
import "./src/start/load-env";
${imports.join("\n")}

${buildStatements.join("\n")}

// next.config's turbopack.resolveAlias: plugins such as next-intl's put their module aliases there.
// Relative targets are the app's files.
function turbopackAliases(): { find: RegExp; replacement: string }[] {
  const config = appConfig as { turbopack?: { resolveAlias?: Record<string, unknown> }; experimental?: { turbo?: { resolveAlias?: Record<string, unknown> } } };
  return Object.entries({ ...config.experimental?.turbo?.resolveAlias, ...config.turbopack?.resolveAlias }).flatMap(([find, target]) => {
    const value = typeof target === "string" ? target : Array.isArray(target) ? target[0] : (target as { default?: unknown } | null)?.default;
    if (typeof value !== "string" || find.includes("*")) return [];
    const replacement = value.startsWith(".") ? fileURLToPath(new URL(value, import.meta.url)) : value;
    return [{ find: new RegExp(\`^\${find.replace(/[.+?^\${}()|[\\]\\\\/]/g, "\\\\$&")}$\`), replacement }];
  });
}

// Modules Next.js provided that another package replaces. A plugin, not resolve.alias, so it runs before
// @vitejs/plugin-rsc, which would otherwise reject server-only in server functions and server routes.
const replacedModules: Record<string, string> = ${JSON.stringify(packageAliases, null, 2).replace(/\n/g, "\n")};

function packageAliases(): Plugin {
  return {
    name: "next-to-start:replaced-modules",
    enforce: "pre",
    resolveId: {
      order: "pre",
      handler(source, importer, options) {
        // Next.js renders client components on the server too, so "client-only" only rejects server components.
        if (source === "client-only" && this.environment.name === "ssr") return EMPTY_MODULE;
        const target = replacedModules[source] ?? replacedModules[source.replace(/\.js$/, "")];
        return target ? this.resolve(target, importer, { ...options, skipSelf: true }) : null;
      },
    },
    load: (id) => (id === EMPTY_MODULE ? "export {};" : null),
  };
}

const EMPTY_MODULE = "\\0next-to-start:empty";

${facts.workflow ? WORKFLOW_ONCE : ""}${inlinedReads.length ? inlineAssetReadsText(inlinedReads) : ""}// webpack gives server modules their source file as import.meta.url, so packages that read files next to
// their source (fonts, images, with outputFileTracingIncludes) keep working. Vite gives the chunk's URL.
function sourceModuleUrls(): Plugin {
  return {
    name: "next-to-start:source-module-urls",
    applyToEnvironment: (environment) => environment.config.consumer === "server",
    transform(code, id) {
      const file = id.split("?")[0] ?? id;
      if (id.includes("/node_modules/") || !code.includes("import.meta.url") || !/\\.[cm]?[jt]sx?$/.test(file)) return null;
      return code.replaceAll("import.meta.url", JSON.stringify(pathToFileURL(file).href));
    },
  };
}

// Next.js keeps these packages external on the server by default (native addons, packages that read
// their own files at runtime), plus the app's serverExternalPackages; transpilePackages are bundled.
// @vercel/og (next/og's replacement) reads its font and wasm from next to its own files.
const nextServerExternals = ${JSON.stringify([...NEXT_SERVER_EXTERNALS, "@vercel/og"]).replace(/","/g, '", "')};
const transpilePackages = (appConfig.transpilePackages as string[] | undefined) ?? [];
// An external import keeps its bare name, which the server resolves from the app's directory; a package
// only a workspace package depends on (pnpm doesn't hoist it) is bundled instead.
const resolvableFromApp = (name: string) => {
  for (let dir = fileURLToPath(new URL(".", import.meta.url)); ; dir = nodePath.dirname(dir)) {
    if (existsSync(nodePath.join(dir, "node_modules", name, "package.json"))) return true;
    if (nodePath.dirname(dir) === dir) return false;
  }
};
const serverResolve = {
  external: [...nextServerExternals, ...((appConfig.serverExternalPackages as string[] | undefined) ?? [])].filter((p) => !transpilePackages.includes(p) && resolvableFromApp(p)),
  noExternal: transpilePackages,
};

// Next.js inlines NEXT_PUBLIC_ variables into browser code at build time.
const publicEnv = Object.fromEntries(
  Object.entries(process.env)
    .filter(([key]) => key.startsWith("NEXT_PUBLIC_"))
    .map(([key, value]) => [\`process.env.\${key}\`, JSON.stringify(value)]),
);

// The SSR build imports the RSC build as index.js; in a package that isn't "type": "module", Vite would name it index.mjs.
const serverBuild = { rolldownOptions: { output: { entryFileNames: "[name].js", chunkFileNames: "assets/[name]-[hash].js" } } };

export default defineConfig({
  server: { port: 3000, allowedHosts: (appConfig.allowedDevOrigins as string[] | undefined) ?? [] },
  resolve: {
    tsconfigPaths: true,
    // Workspace packages still import Next.js modules; these resolve to the app's support modules.
    alias: [
      ...turbopackAliases(),
${alias}
    ],
  },
  environments: {
    client: { define: { ...publicEnv, "process.env": "{}" } },
    ssr: { resolve: serverResolve, build: serverBuild },
    rsc: { resolve: serverResolve, build: serverBuild },
  },
  // webpack only warns when a package imports a name its dependency doesn't export (peer version
  // mismatches); Rolldown fails the build. Shimmed names are undefined, as they were under Next.js.
  build: { rolldownOptions: { shimMissingExports: true } },
  // A plugin package may resolve another installed copy of Vite (a monorepo's lockfile can keep one per
  // minor), and its types then don't match this one's.
  plugins: [
    ${plugins.join(",\n    ")},
  ] as unknown as PluginOption[],
});
`;
}

const inlineAssetReadsText = (reads: NonNullable<ViteConfigInput["inlinedReads"]>) => `// Next.js traced the fonts and images these modules read and shipped them with the server; Vite bundles the
// modules and leaves the files behind. The build puts each file's bytes where it was read; the source
// is unchanged, so a package other Next.js apps share keeps working there.
const inlinedReads = ${JSON.stringify(reads.map((r) => ({ ...r, response: r.response ?? false, module: r.module.replace(/^(?!\.)/, "./"), file: r.file.replace(/^(?!\.)/, "./") })), null, 2)}.map((read) => ({
  ...read,
  module: fileURLToPath(new URL(read.module, import.meta.url)),
  file: fileURLToPath(new URL(read.file, import.meta.url)),
}));

function inlineAssetReads(): Plugin {
  return {
    name: "next-to-start:inline-asset-reads",
    enforce: "pre",
    applyToEnvironment: (environment) => environment.config.consumer === "server",
    transform(code, id) {
      const reads = inlinedReads.filter((read) => read.module === id.split("?")[0]);
      if (!reads.length) return null;
      let out = code;
      for (const read of reads) {
        if (!out.includes(read.text)) this.error(\`\${read.module} no longer has \${read.text}; update inlinedReads in vite.config.ts\`);
        this.addWatchFile(read.file);
        const bytes = \`Buffer.from(\${JSON.stringify(readFileSync(read.file).toString("base64"))}, "base64")\`;
        out = out.replaceAll(read.text, read.sync ? bytes : \`Promise.resolve(\${read.response ? \`new Response(\${bytes})\` : bytes})\`);
      }
      return out;
    },
  };
}

`;

const WORKFLOW_ONCE = `// The Workflow SDK transform registers classes and isn't idempotent. Its Nitro module re-runs it on
// Vite's server output, so modules already transformed get a second registration, which throws at boot.
type TransformHook = (this: unknown, code: string, id: string) => unknown;
function transformOnce<P extends { name?: string; transform?: unknown }>(plugin: P): P {
  const transform = plugin.transform as TransformHook | undefined;
  if (plugin.name !== "workflow:transform" || typeof transform !== "function") return plugin;
  return { ...plugin, transform(this: unknown, code: string, id: string) { return code.includes("__wf_cls") ? null : transform.call(this, code, id); } };
}

function workflowOnce(): Plugin[] {
  return (workflow() as Plugin[]).map((plugin) => {
    const nitroHooks = (plugin as { nitro?: { setup?: (nitro: { hooks: { hook: (name: string, fn: (...args: never[]) => void) => void } }) => unknown } }).nitro;
    if (!nitroHooks?.setup) return transformOnce(plugin);
    const setup = nitroHooks.setup;
    return {
      ...plugin,
      nitro: {
        ...nitroHooks,
        async setup(nitro: Parameters<typeof setup>[0]) {
          await setup(nitro);
          nitro.hooks.hook("rollup:before", (_nitro: unknown, config: { plugins: { name?: string }[] }) => {
            config.plugins = config.plugins.map(transformOnce);
          });
        },
      },
    } as Plugin;
  });
}

`;

/** resolve.alias entries for tsconfig paths (the first target of each), wildcard or exact. */
function pathAliases(paths: Record<string, string[]>): string[] {
  const escape = (text: string) => text.replace(/[/.$^+?()[\]{}|\\]/g, "\\$&");
  const out: string[] = [];
  // TypeScript takes the longest matching prefix; Vite takes the first alias that matches.
  const prefix = (pattern: string) => (pattern.includes("*") ? pattern.indexOf("*") : 1e9);
  for (const [pattern, targets] of Object.entries(paths).sort(([a], [b]) => prefix(b) - prefix(a))) {
    const target = targets[0];
    if (!target) continue;
    if (pattern.endsWith("/*") && target.endsWith("/*")) {
      const url = JSON.stringify(target.slice(0, -1).replace(/^(?!\.)/, "./"));
      out.push(`      { find: /^${escape(pattern.slice(0, -1))}(.*)$/, replacement: \`\${fileURLToPath(new URL(${url}, import.meta.url))}$1\` },`);
    } else if (!pattern.includes("*")) {
      out.push(`      { find: /^${escape(pattern)}$/, replacement: fileURLToPath(new URL(${JSON.stringify(target.replace(/^(?!\.)/, "./"))}, import.meta.url)) },`);
    }
  }
  return out;
}

export const serverEntryText = (hasProxy: boolean, actionModules: readonly string[] = []) => `// Written by the Next.js to TanStack Start codemod: next.config's redirects, rewrites and headers,
// then proxy.ts, run in front of TanStack Start, as they did in front of Next.js.
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

import appConfig from "../app.config";
${actionModules.length ? `// Start's RSC build lists the server functions it may run before it builds client components, from the
// modules the server reaches. Server actions only client components import would be missing from that
// list, and calling one would fail with "Server function info not found".
${actionModules.map((m) => `import ${JSON.stringify(m)};`).join("\n")}
` : ""}${hasProxy ? 'import * as proxyModule from "./proxy";\n' : ""}import { runNextPipeline${hasProxy ? ", type Proxy" : ""} } from "./start/next/request";
${hasProxy ? `
// proxy.ts exports its function as \`proxy\` or as the default; middleware.ts as \`middleware\`.
const { default: defaultProxy, proxy: namedProxy, middleware, config: proxyConfig } = proxyModule as {
  default?: Proxy;
  proxy?: Proxy;
  middleware?: Proxy;
  config?: { matcher?: string | string[] };
};
const proxy = defaultProxy ?? namedProxy ?? middleware;
` : ""}
export default createServerEntry({
  fetch(request, opts) {
    return runNextPipeline(request, { config: appConfig${hasProxy ? ", proxy, matcher: proxyConfig?.matcher" : ""} }, (next) => handler.fetch(next, opts));
  },
});
`;

export const routerText = `// Written by the Next.js to TanStack Start codemod.
import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { routeTree } from "./routeTree.gen";
import { setActionRouter } from "./start/actions";
import { pathPrefixRewrite } from "./start/path-prefix";
import { parseSearch, stringifySearch } from "./start/search";

export function getRouter() {
  const queryClient = new QueryClient();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    // Search params stay strings, as Next.js pages read them.
    parseSearch,
    stringifySearch,
    // Paths proxy.ts rewrites under a prefix (a locale) keep their URL in the browser, as in Next.js.
    rewrite: pathPrefixRewrite(),
    scrollRestoration: true,
    defaultPreload: "intent",
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  setActionRouter(router);
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
`;

const NEXT_SCRIPTS: [RegExp, string][] = [
  [/\bnext dev\b(\s+--turbo(pack)?)?/, "vite dev"],
  [/\bnext build\b(\s+--turbo(pack)?)?/, "vite build"],
  [/\bnext start\b/, "node .output/server/index.mjs"],
];

/**
 * The lowest version of a package the app already lists that Start's packages work with: plugin-react 6.0
 * takes @rolldown/plugin-babel 0.2, not 0.3; react-router-ssr-query's peers want react-query 5.102.
 */
const FLOORS: Record<string, string> = {
  "@vitejs/plugin-react": VERSIONS.devDependencies["@vitejs/plugin-react"],
  "@vitejs/plugin-rsc": VERSIONS.devDependencies["@vitejs/plugin-rsc"],
  vite: VERSIONS.devDependencies.vite,
  nitro: VERSIONS.devDependencies.nitro,
  "@tanstack/react-query": "^5.102.0",
};

/** True when the lowest version `range` allows is older than `version`; false when either can't be read. */
function olderThan(range: string, version: string): boolean {
  const parts = (text: string) => /(\d+)\.(\d+)(?:\.(\d+))?/.exec(text)?.slice(1).map((n) => Number(n ?? 0));
  const [a, b] = [parts(range), parts(version)];
  if (!a || !b || /^(catalog|workspace|link|file|npm):/.test(range)) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! < b[i]!;
  return false;
}

/** The major of a version range, or NaN for `catalog:`, `workspace:*` and the like (kept as they are). */
function majorOf(range: string): number {
  const match = /(\d+)(?:\.\d+)?/.exec(range);
  return match && !/^(catalog|workspace|link|file|npm):/.test(range) ? Number(match[1]) : NaN;
}

/**
 * `workspace`: what other packages in the repo declare for a dependency the
 * migration adds ("catalog:test", "^8.3.6"), so the app shares their copy.
 */
export function migratePackageJson(json: Record<string, any>, facts: ConfigFacts, remove: string[], workspace: Record<string, string> = {}): Record<string, any> {
  const out = JSON.parse(JSON.stringify(json));
  for (const [name, script] of Object.entries<string>(out.scripts ?? {})) {
    let next = script;
    for (const [pattern, replacement] of NEXT_SCRIPTS) next = next.replace(pattern, replacement);
    if (/^tsc\b/.test(next) || / tsc\b/.test(next)) next = `tsr generate && ${next}`;
    out.scripts[name] = next;
  }
  for (const section of ["dependencies", "devDependencies"]) {
    for (const name of remove) if (out[section]) delete out[section][name];
  }
  const add = (section: "dependencies" | "devDependencies", entries: Record<string, string>) => {
    out[section] ??= {};
    for (const [name, version] of Object.entries(entries)) {
      const other = section === "dependencies" ? "devDependencies" : "dependencies";
      const existing: string | undefined = out[section][name] ?? out[other]?.[name] ?? workspace[name];
      // A version the app (or else another workspace package) already pins or takes from a catalog stays,
      // so workspace packages share one copy, unless its major is older than the one Start needs, or
      // (for the packages whose peers Start's other packages pin) its minor.
      const floor = FLOORS[name];
      if (existing && !(majorOf(existing) < majorOf(version)) && !(floor && olderThan(existing, floor))) {
        if (!out[section][name]) {
          out[section][name] = existing;
          delete out[other]?.[name];
        }
        continue;
      }
      delete out[other]?.[name];
      out[section][name] = existing && floor && majorOf(existing) === majorOf(version) ? floor : version;
    }
  };
  add("dependencies", VERSIONS.dependencies);
  add("devDependencies", VERSIONS.devDependencies);
  for (const [name, version] of Object.entries({ ...VERSIONS.reactTypes, ...VERSIONS.typescript })) {
    const section = out.dependencies?.[name] ? "dependencies" : out.devDependencies?.[name] ? "devDependencies" : null;
    if (section) add(section, { [name]: version });
  }
  if (facts.reactCompiler) add("devDependencies", VERSIONS.reactCompiler);
  if (facts.lingui) add("devDependencies", VERSIONS.lingui);
  if (facts.svgr) add("devDependencies", VERSIONS.svgr);
  if (facts.tailwind) add("devDependencies", { "@tailwindcss/vite": facts.tailwind });
  for (const section of ["dependencies", "devDependencies"]) {
    if (out[section]) out[section] = Object.fromEntries(Object.entries(out[section]).sort(([a], [b]) => a.localeCompare(b)));
  }
  return out;
}

/** tsconfig.json without Next.js's plugin and generated types, with the workspace aliases as paths. */
export function migrateTsconfig(json: Record<string, any>, aliases: Record<string, string>): Record<string, any> {
  const out = JSON.parse(JSON.stringify(json));
  const options = (out.compilerOptions ??= {});
  if (Array.isArray(options.plugins)) {
    options.plugins = options.plugins.filter((p: { name?: string }) => p.name !== "next");
    if (!options.plugins.length) delete options.plugins;
  }
  // The support modules use ES2015+ syntax (private fields, iterating Maps); Next.js compiled with SWC whatever the target said.
  if (typeof options.target === "string" && /^es(3|5)$/i.test(options.target)) options.target = "ES2017";
  // Start and Router publish their entry points as package exports, which "node" (node10) resolution can't read.
  if (typeof options.moduleResolution === "string" && /^(node|node10|classic)$/i.test(options.moduleResolution)) options.moduleResolution = "bundler";
  options.paths ??= {};
  for (const [from, to] of Object.entries(aliases)) options.paths[from] = [`./${to}`];
  if (Array.isArray(out.include)) out.include = out.include.filter((p: string) => !p.includes(".next"));
  if (Array.isArray(out.exclude)) out.exclude = out.exclude.filter((p: string) => p !== ".next");
  return out;
}
