/**
 * What the packages under `packages/` are. Pure: the workflow reads the
 * files in a step and gives the result to every rule.
 *
 * A package is a directory with a package.json at `packages/<name>` (flat,
 * as workflow packages are: `packages/next-16-to-tanstack-start-1`) or at
 * `packages/<framework>/<version>` (models: `packages/next/16`).
 *
 * Its `codemod-models-check.json` may say:
 *
 * ```json
 * {
 *   "kind": "workflow" | "framework" | "library" | "tool" | "concept",
 *   "modules": ["jsonwebtoken", "jsonwebtoken/**"],
 *   "framework": "tanstack-start",
 *   "aliases": ["start"],
 *   "builtOn": ["tanstack-router", "react"],
 *   "emitted": ["stand-ins/**"]
 * }
 * ```
 *
 * `builtOn` lists the frameworks the model's framework depends on, whose
 * models and modules it may use. Without it, it is derived from the real
 * dependencies (`builtOnFromSubject`): what the framework's npm package
 * requires (`SUBJECT_PACKAGES` in `frameworks.ts`), and the model's own
 * package.json dependencies and peers on real packages. A config `builtOn`
 * replaces the derived list.
 *
 * A library model describes one library's API (jsonwebtoken-9, Node's
 * `node:crypto`). Its subject's name is often an ordinary word (`node`,
 * `glob`, `ws`, `validator`), so other models are checked against it by
 * module specifier only, never by identifier or path: `modules` lists its
 * specifier globs (default: `<subject>` and `<subject>/**`).
 *
 * Without `kind`: `DEFAULT_KINDS` by framework (docker is a tool), then a
 * workflow when the directory name has `-to-` or a `workflow.ts` sits at its
 * root, else a framework model. Without `framework`: the `<framework>` dir
 * of a model, or the package name without its scope and version.
 * `DEFAULT_CONFIG` fills in for packages that have no config file yet; a
 * package's own file replaces its default.
 */

import { builtOnFromSubject } from "./frameworks.ts";

/** The per-package config file. */
export const CONFIG_FILE = "codemod-models-check.json";

/** What a package is. */
export type PackageKind = "workflow" | "framework" | "library" | "tool" | "concept";

/** `codemod-models-check.json`. */
export interface PackageConfig {
  kind?: PackageKind;
  framework?: string;
  aliases?: string[];
  modules?: string[];
  builtOn?: string[];
  emitted?: string[];
}

/** A package as the rules see it. */
export interface PackageInfo {
  dir: string;
  name: string | null;
  kind: PackageKind;
  /** Where `kind` came from. */
  kindFrom: "config" | "default" | "name" | "workflow.ts";
  /** The framework a model is about; null for workflows. */
  framework: string | null;
  aliases: readonly string[];
  /** Specifier globs of its subject (libraries: the only way other models are matched against it). */
  modules: readonly string[];
  builtOn: readonly string[];
  /** Where `builtOn` came from: the config, or the framework's real dependencies. */
  builtOnFrom: "config" | "dependencies";
  emitted: readonly string[];
}

/** Packages by dir. */
export type Packages = Readonly<Record<string, PackageInfo>>;

/** Kinds by framework, for packages whose config does not say. */
export const DEFAULT_KINDS: Readonly<Record<string, PackageKind>> = {
  docker: "tool",
};

/** Config for packages that have no config file yet. */
export const DEFAULT_CONFIG: Readonly<Record<string, PackageConfig>> = {
  "packages/tanstack-start/1": { emitted: ["stand-ins/**", "src/next-compat/stand-ins.ts"] },
};

/** Check a parsed config; the errors name the field. */
export function checkConfig(value: unknown): { config: PackageConfig; errors: string[] } {
  const errors: string[] = [];
  const config: PackageConfig = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { config, errors: ["not a JSON object"] };
  const v = value as Record<string, unknown>;
  const strings = (key: "aliases" | "modules" | "builtOn" | "emitted") => {
    if (v[key] === undefined) return;
    if (Array.isArray(v[key]) && (v[key] as unknown[]).every((s) => typeof s === "string")) config[key] = v[key] as string[];
    else errors.push(`"${key}" must be an array of strings`);
  };
  if (v.kind !== undefined) {
    if (["workflow", "framework", "library", "tool", "concept"].includes(v.kind as string)) config.kind = v.kind as PackageKind;
    else errors.push(`"kind" must be workflow, framework, library, tool or concept`);
  }
  if (v.framework !== undefined) {
    if (typeof v.framework === "string") config.framework = v.framework;
    else errors.push(`"framework" must be a string`);
  }
  strings("aliases");
  strings("modules");
  strings("builtOn");
  strings("emitted");
  return { config, errors };
}

/**
 * A package from its dir, package.json name, config, whether it has a root
 * `workflow.ts`, and its package.json dependencies and peers on real
 * packages (not `@codemod-models/*`, not `codemod`).
 */
export function classify(dir: string, name: string | null, own: PackageConfig | null, hasWorkflow: boolean, realDeps: readonly string[] = []): PackageInfo {
  const config = own ?? DEFAULT_CONFIG[dir] ?? {};
  const parts = dir.split("/");
  const base = parts.at(-1)!;
  const fromName = name ? name.replace(/^@[^/]+\//, "").replace(/-\d[\w.]*$/, "") : base.replace(/-\d[\w.]*$/, "");
  const framework = config.framework ?? (parts.length === 3 ? parts[1]! : fromName);
  let kind: PackageKind;
  let kindFrom: PackageInfo["kindFrom"];
  if (config.kind) [kind, kindFrom] = [config.kind, "config"];
  else if (DEFAULT_KINDS[framework]) [kind, kindFrom] = [DEFAULT_KINDS[framework]!, "default"];
  else if (base.includes("-to-")) [kind, kindFrom] = ["workflow", "name"];
  else if (hasWorkflow) [kind, kindFrom] = ["workflow", "workflow.ts"];
  else [kind, kindFrom] = ["framework", "default"];
  return {
    dir,
    name,
    kind,
    kindFrom,
    framework: kind === "workflow" ? null : framework,
    aliases: config.aliases ?? [],
    modules: config.modules ?? [],
    builtOn: kind === "workflow" ? [] : (config.builtOn ?? builtOnFromSubject(framework, realDeps)),
    builtOnFrom: config.builtOn ? "config" : "dependencies",
    emitted: config.emitted ?? [],
  };
}

/** The package a target-relative path is in: the longest package dir it is under. */
export function packageOf(path: string, packages: Packages): PackageInfo | null {
  let best: PackageInfo | null = null;
  for (const info of Object.values(packages)) {
    if (path.startsWith(info.dir + "/") && (!best || info.dir.length > best.dir.length)) best = info;
  }
  return best;
}

/** A package by its package.json name. */
export function packageNamed(name: string, packages: Packages): PackageInfo | null {
  return Object.values(packages).find((p) => p.name === name) ?? null;
}

/** The package an `@codemod-models/*` specifier names (`@codemod-models/next-16/sub` → next-16). */
export function packageOfSpecifier(specifier: string, packages: Packages): PackageInfo | null {
  return specifier.startsWith("@codemod-models/") ? packageNamed(specifier.split("/").slice(0, 2).join("/"), packages) : null;
}

/** A glob as a regular expression: `**` crosses directories, `*` and `?` stay inside one. */
export function globToRegExp(glob: string): RegExp {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === "*" && glob[i + 1] === "*") {
      const slash = glob[i + 2] === "/";
      out += slash ? "(?:.*/)?" : ".*";
      i += slash ? 2 : 1;
    } else if (c === "*") out += "[^/]*";
    else if (c === "?") out += "[^/]";
    else out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}

/** Whether a target-relative path is an emitted file of its package. */
export function isEmitted(path: string, packages: Packages): boolean {
  const pkg = packageOf(path, packages);
  if (!pkg) return false;
  const inner = path.slice(pkg.dir.length + 1);
  return pkg.emitted.some((glob) => globToRegExp(glob).test(inner));
}
