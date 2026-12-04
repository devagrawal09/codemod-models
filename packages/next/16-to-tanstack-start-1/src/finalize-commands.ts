// The commands of the optional finalize steps (`--param finalize=true`, see finalize.ts) and what the
// workflow body reads from their results. The body runs again on every resume, so this module
// reads nothing: it only builds commands and parses what they printed.
//
// Every command is a fixed template per package manager or formatter; the only values put in one
// are paths and a script name the run found in the repo, each quoted as one word (shell`...`).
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

// ------------------------------------------------------------------ bins ---

/**
 * The first of `paths` (relative to the target) that is an executable file. A shell test, not
 * codemod/files: pnpm links node_modules/.bin entries as symlinks, which `test -x` follows and
 * files.exists refuses. Nothing runs and nothing is written; the paths are only ever repo-local bins.
 */
export const findBinTask = (paths: readonly string[]): ShellTask =>
  shell({ allowFailure: true })`for p in ${paths}; do if [ -f "$p" ] && [ -x "$p" ]; then echo "$p"; exit 0; fi; done; exit 1`;

/** The path findBinTask printed, when it is one of those it was given. */
export function foundBin(paths: readonly string[], result: { skipped?: boolean; stdout?: string; exitCode?: number }): string | null {
  if (result.skipped || result.exitCode !== 0) return null;
  const printed = (result.stdout ?? "").trim().split("\n").at(-1)?.trim() ?? "";
  return paths.includes(printed) ? printed : null;
}

const appPrefix = (appDir: string) => (appDir === "" || appDir === "." ? "" : `${appDir.replace(/\/+$/, "")}/`);

/** Where the app's `tsr` may be, relative to the target: the app's own node_modules, then the root's (hoisted). */
export function routeCliCandidates(appDir: string): string[] {
  const app = appPrefix(appDir);
  return app ? [`${app}node_modules/.bin/tsr`, "node_modules/.bin/tsr"] : ["node_modules/.bin/tsr"];
}

/** A tsr path from routeCliCandidates, relative to the app, which routeTreeTask runs in. */
export function routeCliFromApp(appDir: string, found: string): string {
  const app = appPrefix(appDir);
  if (!app || found.startsWith(app)) return found.slice(app.length);
  return app.split("/").filter(Boolean).map(() => "..").join("/") + "/" + found;
}

/** `tsr generate` in the app's directory, which writes src/routeTree.gen.ts. */
export const routeTreeTask = (appDir: string, bin: string): ShellTask =>
  shell({ cwd: appDir === "" ? "." : appDir })`${bin.startsWith(".") ? bin : `./${bin}`} generate`;

export type FormatterName = "oxfmt" | "prettier" | "biome";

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