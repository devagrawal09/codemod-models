// What a person runs after the migration, as optional steps (`--param finalize=true`): refresh the
// lockfile with the repo's package manager, check that a frozen install passes, generate the route
// tree with the app's own TanStack Router CLI, and format the files the migration wrote with the
// repo's own formatter. Nothing here runs in a dry run, and nothing runs that the repo doesn't have:
// a missing or unsupported piece is reported with what to do, never guessed. These read the target,
// so they run inside steps; the commands are in finalize-commands.ts.
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";

import type { FinalizeOptions, FormatterName, ManagerName } from "./finalize-commands.ts";

/** Files a package manager keeps its settings in, which an install may change (pnpm adds releases to minimumReleaseAgeExclude). */
const CONFIG_FILES = ["package.json", "pnpm-workspace.yaml", ".npmrc", ".yarnrc.yml", ".yarnrc", "bunfig.toml"];

export interface FinalizePlan {
  /** Null when the lockfile can't be refreshed here; `blocked` says why. */
  manager: { name: ManagerName; declared: string | null; lockfile: string } | null;
  blocked: string | null;
  /** The package manager's config files as they were before the install. */
  config: Record<string, string | null>;
  /** The app declares @tanstack/router-cli (the migration adds it), whose `tsr` generates the route tree. */
  routeCli: boolean;
  /** `formatScript`, when it names one of the root package.json's scripts. */
  formatScript: { name: string; found: boolean } | null;
  /** Formatters the root declares with their config, by their bin; more than one is ambiguous. */
  formatters: FormatterName[];
}

/** What the finalize steps can do on this target. Run in a step, after the migration. */
export function planFinalize(appDir: string, options: FinalizeOptions): FinalizePlan {
  const deps = dependencies();
  const pm = deps.packageManager;
  let manager: FinalizePlan["manager"] = null;
  let blocked: string | null = null;
  if (!pm) blocked = "the target has no package.json at its root: run the workflow at the workspace root (-t <root> --param app=<dir>)";
  else if (!pm.lockfile)
    blocked = `no lockfile at the target's root for ${pm.name}: run the workflow at the workspace root (where the lockfile is), or install with your own command; the migration doesn't create a lockfile the repo doesn't keep`;
  else manager = { name: pm.name, declared: pm.version, lockfile: pm.lockfile };
  const config: Record<string, string | null> = {};
  for (const file of CONFIG_FILES) config[file] = files.exists(file) ? files.read(file) : null;
  const root = deps.package(".");
  const app = deps.package(appDir === "" ? "." : appDir);
  const scripts: Record<string, unknown> = config["package.json"] ? (JSON.parse(config["package.json"]).scripts ?? {}) : {};
  return {
    manager,
    blocked,
    config,
    routeCli: Boolean(app?.declaration("@tanstack/router-cli")),
    formatScript: options.formatScript ? { name: options.formatScript, found: typeof scripts[options.formatScript] === "string" } : null,
    formatters: FORMATTERS.filter((f) => root?.declaration(f.package) && f.configs.some((c) => files.exists(c) || (c === "package.json#prettier" && config["package.json"]?.includes('"prettier":')))).map((f) => f.name),
  };
}

/** Lines the install added to or removed from the package manager's config files. */
export function configChanges(before: Record<string, string | null>, after: Record<string, string | null>): { file: string; added: string[]; removed: string[] }[] {
  const out: { file: string; added: string[]; removed: string[] }[] = [];
  for (const file of Object.keys(before)) {
    const was = before[file] ?? "";
    const now = after[file] ?? "";
    if (was === now) continue;
    const wasLines = new Set(was.split("\n").map((l) => l.trimEnd()));
    const nowLines = new Set(now.split("\n").map((l) => l.trimEnd()));
    out.push({ file, added: [...nowLines].filter((l) => l.trim() && !wasLines.has(l)), removed: [...wasLines].filter((l) => l.trim() && !nowLines.has(l)) });
  }
  return out;
}

/** The config files again, after the install. */
export function readConfig(before: Record<string, string | null>): Record<string, string | null> {
  return Object.fromEntries(Object.keys(before).map((file) => [file, files.exists(file) ? files.read(file) : null]));
}

// ----------------------------------------------------------- route tree ---

/** The app's own `tsr` (from @tanstack/router-cli), relative to the app; null when the install left none. */
export function routeCliBin(appDir: string): string | null {
  const app = appDir === "" || appDir === "." ? "" : `${appDir}/`;
  const up = app ? app.split("/").filter(Boolean).map(() => "..").join("/") + "/" : "";
  if (files.exists(`${app}node_modules/.bin/tsr`)) return "node_modules/.bin/tsr";
  if (app && files.exists("node_modules/.bin/tsr")) return `${up}node_modules/.bin/tsr`;
  return null;
}

// ------------------------------------------------------------ formatter ---

/**
 * Formatters the run recognizes: declared at the root, with their config file there, and their
 * bin installed. Each formats the files given and nothing else.
 */
const FORMATTERS: { name: FormatterName; package: string; configs: string[]; extensions: RegExp }[] = [
  { name: "oxfmt", package: "oxfmt", configs: [".oxfmtrc.json", ".oxfmtrc.jsonc"], extensions: /\.(m|c)?(j|t)sx?$|\.(jsonc?|css|scss|less|md|mdx|ya?ml|html|vue)$/ },
  {
    name: "prettier",
    package: "prettier",
    configs: [".prettierrc", ".prettierrc.json", ".prettierrc.yaml", ".prettierrc.yml", ".prettierrc.js", ".prettierrc.cjs", ".prettierrc.mjs", "prettier.config.js", "prettier.config.cjs", "prettier.config.mjs", "package.json#prettier"],
    extensions: /\.(m|c)?(j|t)sx?$|\.(jsonc?|css|scss|less|md|mdx|ya?ml|html|vue)$/,
  },
  { name: "biome", package: "@biomejs/biome", configs: ["biome.json", "biome.jsonc"], extensions: /\.(m|c)?(j|t)sx?$|\.(jsonc?|css)$/ },
];

/** Lockfiles and generated files a formatter isn't given. */
const NOT_FORMATTED = /(^|\/)(pnpm-lock\.yaml|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?|routeTree\.gen\.ts)$/;

/** The files `formatter` is given: those the migration wrote that it formats, and that are still there. */
export function filesToFormat(formatter: FormatterName, changed: readonly string[]): string[] {
  const extensions = FORMATTERS.find((f) => f.name === formatter)!.extensions;
  return changed.filter((path) => extensions.test(path) && !NOT_FORMATTED.test(path) && !path.startsWith("-") && files.exists(path));
}

/** The formatter's bin at the root, or null when it isn't installed. */
export function formatterBin(formatter: FormatterName): string | null {
  const bin = `node_modules/.bin/${formatter}`;
  return files.exists(bin) ? `./${bin}` : null;
}
