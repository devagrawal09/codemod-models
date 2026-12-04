// What a person runs after the migration, as optional steps (`--param finalize=true`): refresh the
// lockfile with the repo's package manager, check that a frozen install passes, generate the route
// tree with the app's own TanStack Router CLI, and format the files the migration wrote with the
// repo's own formatter. Nothing here runs in a dry run, and nothing runs that the repo doesn't have:
// a missing or unsupported piece is reported with what to do, never guessed.
//
// Every command is a fixed template per package manager or formatter; the only values put in one
// are paths and a script name the run found in the repo, each quoted as one word (shell`...`).
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";
import { shell, type ShellTask } from "codemod/workflow";

export interface FinalizeOptions {
  enabled: boolean;
  /** A root package.json script to format with, in place of a formatter the run detects. */
  formatScript: string | null;
  /** Keep the package manager's own edits to its config (pnpm adding a release to minimumReleaseAgeExclude) without failing the run. */
  acceptConfigChanges: boolean;
}

const truthy = (value: unknown) => value === true || value === "true" || value === 1 || value === "1";

/** `--param finalize=true`, `--param formatScript=<script>`, `--param acceptConfigChanges=true`. */
export function finalizeOptions(params: Record<string, unknown>): FinalizeOptions {
  const script = typeof params.formatScript === "string" && params.formatScript.trim() ? params.formatScript.trim() : null;
  return { enabled: truthy(params.finalize), formatScript: script, acceptConfigChanges: truthy(params.acceptConfigChanges) };
}

// ------------------------------------------------------------------ git ---

/** `git status --porcelain=v1 -z --no-renames --untracked-files=all`, by path. */
export function parseGitStatus(stdout: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of stdout.split("\0")) {
    if (entry.length < 4) continue;
    out[entry.slice(3)] = entry.slice(0, 2);
  }
  return out;
}

/** The files the migration wrote: changed after it and clean before it. Ones already changed before can't be told apart. */
export function changedByMigration(before: Record<string, string>, after: Record<string, string>): { changed: string[]; alreadyChanged: string[] } {
  const changed: string[] = [];
  const alreadyChanged: string[] = [];
  for (const path of Object.keys(after).sort()) {
    if (after[path] === " D" || after[path] === "D ") continue;
    if (path in before) alreadyChanged.push(path);
    else changed.push(path);
  }
  return { changed, alreadyChanged };
}

export const gitStatus = (): ShellTask => shell({ allowFailure: true })`git status --porcelain=v1 -z --no-renames --untracked-files=all`;

// ------------------------------------------------------ package manager ---

export type ManagerName = "pnpm" | "npm" | "yarn" | "bun";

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

/** The installed package manager's version, to compare with the one package.json's `packageManager` declares. */
export function versionTask(name: ManagerName): ShellTask {
  switch (name) {
    case "pnpm":
      return shell({ allowFailure: true })`pnpm --version`;
    case "npm":
      return shell({ allowFailure: true })`npm --version`;
    case "yarn":
      return shell({ allowFailure: true })`yarn --version`;
    case "bun":
      return shell({ allowFailure: true })`bun --version`;
  }
}

/** Why the installed version can't refresh the lockfile, or null: a declared version has to match exactly, as corepack would run it. */
export function versionProblem(name: ManagerName, declared: string | null, result: { stdout: string; exitCode: number }): string | null {
  const installed = result.stdout.trim().split("\n").at(-1)?.trim() ?? "";
  if (result.exitCode !== 0 || !/^\d+\.\d+/.test(installed)) return `${name} isn't installed here (\`${name} --version\` exited ${result.exitCode}): install it, or enable corepack, and run again`;
  if (declared && declared.split("+")[0] !== installed)
    return `package.json declares ${name}@${declared} but \`${name} --version\` is ${installed}: run with the declared version (corepack enable, or install ${name}@${declared}) so the lockfile is written the way the repo's CI reads it`;
  return null;
}

const yarnBerry = (version: string) => Number(version.split(".")[0]) >= 2;

/**
 * The install that refreshes the lockfile at the target's root. Frozen-lockfile defaults (pnpm and
 * Yarn turn them on in CI) are turned off explicitly; nothing else is overridden, so the repo's own
 * settings (release-age policies, build approvals) apply.
 */
export function refreshTask(name: ManagerName, version: string): ShellTask {
  switch (name) {
    case "pnpm":
      return shell`pnpm install --no-frozen-lockfile`;
    case "npm":
      return shell`npm install`;
    case "yarn":
      return yarnBerry(version) ? shell`yarn install --no-immutable` : shell`yarn install --no-frozen-lockfile`;
    case "bun":
      return shell`bun install`;
  }
}

/** The install CI runs, which fails when the lockfile is behind the manifests. */
export function verifyTask(name: ManagerName, version: string): ShellTask {
  switch (name) {
    case "pnpm":
      return shell({ allowFailure: true })`pnpm install --frozen-lockfile`;
    case "npm":
      return shell({ allowFailure: true })`npm ci`;
    case "yarn":
      return yarnBerry(version) ? shell({ allowFailure: true })`yarn install --immutable` : shell({ allowFailure: true })`yarn install --frozen-lockfile`;
    case "bun":
      return shell({ allowFailure: true })`bun install --frozen-lockfile`;
  }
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

/** Runs a root package.json script the person named, with the repo's package manager. */
export function scriptTask(name: ManagerName, script: string): ShellTask {
  switch (name) {
    case "pnpm":
      return shell`pnpm run ${script}`;
    case "npm":
      return shell`npm run ${script}`;
    case "yarn":
      return shell`yarn run ${script}`;
    case "bun":
      return shell`bun run ${script}`;
  }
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

/** `tsr generate` in the app's directory, which writes src/routeTree.gen.ts. */
export const routeTreeTask = (appDir: string, bin: string): ShellTask =>
  shell({ cwd: appDir === "" ? "." : appDir })`${bin.startsWith(".") ? bin : `./${bin}`} generate`;

// ------------------------------------------------------------ formatter ---

export type FormatterName = "oxfmt" | "prettier" | "biome";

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

export function formatTask(formatter: FormatterName, bin: string, paths: readonly string[]): ShellTask {
  switch (formatter) {
    case "oxfmt":
      return shell`${bin} ${paths}`;
    case "prettier":
      return shell`${bin} --write --ignore-unknown ${paths}`;
    case "biome":
      return shell`${bin} format --write --no-errors-on-unmatched ${paths}`;
  }
}

/** The last lines of what a command printed, for a report. */
export function tail(result: { stdout?: string; stderr?: string }, lines = 15): string {
  const text = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.trim();
  return text.split("\n").slice(-lines).join("\n");
}
