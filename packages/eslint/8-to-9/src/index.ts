// @codemod-models/eslint-8-to-9: a root legacy ESLint config (.eslintrc.*) to eslint.config.js.
// Reads with @codemod-models/eslint-8 and writes with @codemod-models/eslint-9, both
// created with { checkVersion: false }: the package still declares ESLint 8 while
// its config moves, and a package already bumped to 9 may still hold an .eslintrc.
//
// The config moves through FlatCompat, as Dot's eslintrc-to-flat-config does: its
// extends, plugins, env, globals, parserOptions, rules, settings and overrides go
// into `compat.config({...})` in source order, its ignorePatterns and the
// .eslintignore patterns into a global ignores element. A config the migration
// can't move with the same meaning gets a `TODO(eslintrc-to-flat): <why>.` line
// (JavaScript and YAML) or is only reported (JSON and the extensionless .eslintrc).

import type { SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { semver } from "codemod/deps";
import { deleteFile, files } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { eslint as eslint8, LEGACY_FILES, readExtends, type Dict, type LegacyConfig, type Static } from "@codemod-models/eslint-8";
import { compatCallText, eslint as eslint9, flatCompatSetup, ignoresText } from "@codemod-models/eslint-9";

export const MARKER = "TODO(eslintrc-to-flat):";
/** The flat config this migration writes. */
export const FLAT_CONFIG = "eslint.config.js";
/** The top-level keys FlatCompat takes here with the same meaning. */
const ALLOWED = new Set(["root", "extends", "plugins", "env", "parserOptions", "rules", "globals", "settings", "ignorePatterns", "overrides"]);
const OVERRIDE_ALLOWED = new Set(["files", "excludedFiles", "extends", "plugins", "env", "parserOptions", "rules", "globals", "settings", "overrides"]);
/** What ESLint 8 lints by default and flat config doesn't ignore: dotfiles, and the new config itself (a dotfile before). */
const DEFAULT_IGNORES = ["**/.*", FLAT_CONFIG];
/** ESLint 8's default parser options, which flat config's defaults (latest, module) would change. */
const LEGACY_LANGUAGE_OPTIONS = '{ languageOptions: { ecmaVersion: 5, sourceType: "script" } }';

export interface ConfigResult {
  changes: CommitChange[];
  /** Why the config was left for you (it got a TODO line, or is only reported), or null. */
  left: string | null;
  migrated: boolean;
  /** The flat config written. */
  to: string | null;
  /** The npm packages the moved config loads (shareable configs, plugins). */
  packages: string[];
}

class Skip extends Error {}
function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Skip(reason);
}

const pathOf = (node: SgNode) => node.getRoot().relativeFilename().replace(/\\/g, "/").replace(/^\.\//, "");
const isDict = (v: Static | undefined): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);
const sourceSafe = (s: string) => s.replace(/[\r\u2028\u2029]/g, " ").replace(/\n/g, " ");

/** A TODO line on top of a JavaScript or YAML config; JSON and the extensionless .eslintrc are only reported. */
export function flag(node: SgNode, reason: string): ConfigResult {
  const root = node.getRoot().root();
  const name = pathOf(node).split("/").at(-1) ?? "";
  const source = root.text();
  const none = { left: reason, migrated: false, to: null, packages: [] };
  if (source.includes(MARKER)) return { ...none, changes: [] };
  const line = `${MARKER} ${sourceSafe(reason)}.`;
  if (/\.c?js$/.test(name)) return { ...none, changes: [replace(root, `// ${line}\n${source}`)] };
  if (/\.ya?ml$/.test(name)) return { ...none, changes: [replace(root, `# ${line}\n${source}`)] };
  return { ...none, changes: [] };
}

function list(v: Static | undefined, key: string): string[] {
  if (v === undefined) return [];
  const xs = Array.isArray(v) ? v : [v];
  check(xs.every((s) => typeof s === "string" && !!s), `${key} is not a nonempty string pattern/name list`);
  return xs as string[];
}

/** Why a config's values can't move through FlatCompat with the same meaning, or null. Dot's checks, in Dot's order. */
export function blocker(values: Dict): string | null {
  const verify = (cfg: Dict, isOverride: boolean) => {
    check(!("parser" in cfg) && !("processor" in cfg), "custom parser or processor must be migrated manually");
    check(!Object.keys(cfg).some((k) => !(isOverride ? OVERRIDE_ALLOWED : ALLOWED).has(k)), "unsupported config key");
    check(!("root" in cfg) || cfg.root === true, "root:false may depend on an ancestor configuration");
    for (const name of list(cfg.extends, "extends")) check(readExtends(name).kind !== "path", "relative or absolute extends need manual review");
    for (const name of list(cfg.plugins, "plugins")) check(!/[\\*]/.test(name), "unsupported plugin name");
    if (isOverride) check(list(cfg.files, "files").length > 0, "override must have a files selector");
    if (cfg.excludedFiles !== undefined) list(cfg.excludedFiles, "excludedFiles");
    if (cfg.overrides !== undefined) {
      check(Array.isArray(cfg.overrides), "overrides must be an array");
      for (const item of cfg.overrides) {
        check(isDict(item), "override must be an object");
        verify(item, true);
      }
    }
  };
  try {
    verify(values, false);
    return null;
  } catch (e) {
    if (e instanceof Skip) return e.message;
    throw e;
  }
}

/** An `ignorePatterns` or .eslintignore pattern as a flat `ignores` glob (relative to the config's directory); throws for what needs review. */
export function toFlatIgnore(value: string): string {
  check(!/[\\\r\n]/.test(value) && value.trim() === value, "escaped or whitespace-sensitive ignores need manual review");
  const neg = value.startsWith("!") ? "!" : "";
  const raw = value.slice(neg.length);
  check(raw.length > 0 && !raw.startsWith("#") && raw !== "!" && !raw.startsWith("../"), "unsupported ignore pattern");
  const pattern = raw.replace(/^\.\//, "");
  if (pattern.startsWith("/") || raw.startsWith("./")) return neg + pattern.replace(/^\//, "");
  return neg + (pattern.replace(/\/$/, "").includes("/") || pattern.startsWith("**/") ? pattern : "**/" + pattern);
}

/** The packages a config's extends and plugins load, overrides included. */
export function packagesOf(config: LegacyConfig): string[] {
  const out = new Set<string>();
  const visit = (body: NonNullable<LegacyConfig["config"]>["overrides"][number] | NonNullable<LegacyConfig["config"]>) => {
    for (const e of body.extends) if (e.package) out.add(e.package);
    for (const p of body.plugins) out.add(p.package);
    body.overrides.forEach(visit);
  };
  if (config.config) visit(config.config);
  return [...out];
}

/** The comment lines Dot carries over: each comment's text without its markers, line by line. */
function legacyComments(comments: string[]): string[] {
  return comments.flatMap((c) =>
    c
      .replace(/^\/\*|\*\/$|^\/\/|^#/g, "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

function readJson(path: string): { text: string | undefined; value: Dict | undefined } {
  let text: string | undefined;
  try {
    text = files.exists(path) ? files.read(path) : undefined;
  } catch {
    text = undefined;
  }
  if (!text) return { text, value: undefined };
  try {
    const v = JSON.parse(text);
    return { text, value: isDict(v) ? v : undefined };
  } catch {
    return { text, value: undefined };
  }
}

/** Why the package of `path` is off limits: it declares an ESLint major other than 8 or 9. Null when it may move. */
export function versionBlock(path: string): string | null {
  const project = eslint8({ checkVersion: false }).projectOf(path);
  if (!project?.version) return null;
  const major = semver.major(project.version);
  return major === 8 || major === 9 ? null : `${project.manifest} declares eslint ${project.range}, not ESLint 8`;
}

/**
 * Move the root legacy config `node` is in to eslint.config.js: a delete and
 * a create. A nested config, a second legacy config, an existing flat
 * config, package.json "eslintConfig", a config that needs running, a custom
 * parser or processor, path extends, unknown keys and ignores that need
 * review leave the config as it was, with a TODO line.
 */
export function migrateConfig(node: SgNode): ConfigResult {
  const root = node.getRoot().root();
  const path = pathOf(root);
  const name = path.split("/").at(-1) ?? "";
  const none: ConfigResult = { changes: [], left: null, migrated: false, to: null, packages: [] };
  if (!LEGACY_FILES.includes(name)) return none;
  const blocked = versionBlock(path);
  if (blocked) return { ...none, left: blocked };
  const es8 = eslint8({ checkVersion: false });
  const es9 = eslint9({ checkVersion: false });
  try {
    check(path === name, "nested legacy config needs a manual files-scoped flat config");
    check(es9.configFilesIn(".").length === 0, "an existing flat config was left alone");
    check(es8.configFilesIn(".").every((f) => f === name || f === "package.json"), "multiple competing legacy configs");
    check(!es8.findConfigFiles().some((f) => f !== name && f.includes("/") && !f.endsWith("package.json")), "nested legacy configs require a coordinated flat migration");
    const manifest = readJson("package.json");
    check(!manifest.text || manifest.value, "package.json could not be parsed");
    check(!manifest.value || !("eslintConfig" in manifest.value), "package.json also contains legacy ESLint configuration");
    const config = es8.readConfig(path);
    if (!config.static) {
      const js = config.format === "js" || config.format === "cjs";
      check(!js || config.standalone, "computed or shared JavaScript configs must be migrated manually");
      check(false, js ? "JavaScript config is not a static literal" : `config syntax needs manual review: ${config.unreadable}`);
    }
    const values = config.values!;
    const why = blocker(values);
    check(!why, why ?? "");
    const ignores = [...DEFAULT_IGNORES, ...list(values.ignorePatterns, "ignorePatterns").map(toFlatIgnore), ...(es8.ignoreFileIn(".")?.patterns ?? []).map(toFlatIgnore)];
    const moved: Dict = {};
    for (const [k, v] of Object.entries(values)) if (k !== "root" && k !== "ignorePatterns") moved[k] = v;
    const esm = manifest.value?.type === "module";
    const setup = esm
      ? flatCompatSetup("esm", { expression: "dirname(fileURLToPath(import.meta.url))", imports: [{ from: "node:path", named: ["dirname"] }, { from: "node:url", named: ["fileURLToPath"] }] })
      : flatCompatSetup("commonjs");
    const created = es9.createConfig(".", {
      moduleSyntax: esm ? "esm" : "commonjs",
      header: legacyComments(config.comments).map((c) => `Legacy comment: ${sourceSafe(c)}`),
      ...setup,
      elements: [ignoresText(ignores), LEGACY_LANGUAGE_OPTIONS, compatCallText("config", moved)],
    });
    return { changes: [deleteFile(path), ...created], left: null, migrated: true, to: FLAT_CONFIG, packages: packagesOf(config) };
  } catch (e) {
    if (e instanceof Skip) return flag(root, e.message);
    throw e;
  }
}
