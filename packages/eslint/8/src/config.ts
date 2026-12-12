// Legacy config files (.eslintrc.*, package.json "eslintConfig") and .eslintignore, read without running them.

import type { SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { dirOf, join, jsValue, jsonValue, keyName, named, readText, rootOf, Unreadable, unwrap, walk, yamlValue, type Dict, type Static } from "./ast.ts";
import { isPath, readExtends, readParser, readPlugin, rulePlugin, type ExtendsRef, type ParserRef, type PluginRef } from "./naming.ts";

/** The names ESLint 8 looks for in a directory, first match wins (package.json only with an "eslintConfig" key). */
export const CONFIG_NAMES = [".eslintrc.js", ".eslintrc.cjs", ".eslintrc.yaml", ".eslintrc.yml", ".eslintrc.json", ".eslintrc", "package.json"];
/** The legacy config file names (package.json left out). */
export const LEGACY_FILES = CONFIG_NAMES.filter((n) => n !== "package.json");
/** The keys a legacy config may have at its top. */
export const TOP_KEYS = new Set(["root", "ignorePatterns", "env", "globals", "extends", "plugins", "parser", "parserOptions", "processor", "rules", "settings", "overrides", "noInlineConfig", "reportUnusedDisableDirectives"]);
/** The keys an `overrides` entry may have. */
export const OVERRIDE_KEYS = new Set(["files", "excludedFiles", "env", "globals", "extends", "plugins", "parser", "parserOptions", "processor", "rules", "settings", "overrides", "noInlineConfig", "reportUnusedDisableDirectives"]);
/** Directories the model never looks for configs in. */
export const SKIP_DIRS = ["node_modules", ".git", "dist", "build", "coverage", "vendor"];

export type Severity = "off" | "warn" | "error";

/** One rule's setting. */
export interface RuleSetting {
  rule: string;
  /** The plugin prefix (`react` for `react/jsx-key`); null for core rules. */
  plugin: string | null;
  /** Null when the severity isn't 0-2 or off/warn/error. */
  severity: Severity | null;
  /** What follows the severity in an array setting. */
  options: Static[];
  /** As written. */
  value: Static;
}

/** What a config or an override sets. Absent keys are empty (or null). */
export interface ConfigBody {
  env: { [name: string]: boolean };
  /** `readonly`, `writable` or `off`, normalized from booleans and the old spellings. */
  globals: { [name: string]: "readonly" | "writable" | "off" };
  extends: ExtendsRef[];
  plugins: PluginRef[];
  parser: ParserRef | null;
  parserOptions: Dict | null;
  processor: string | null;
  rules: RuleSetting[];
  settings: Dict | null;
  overrides: Override[];
  noInlineConfig: boolean | null;
  reportUnusedDisableDirectives: boolean | null;
  /** Keys ESLint 8 doesn't know at this level. */
  unknownKeys: string[];
  /** Values of the wrong shape (`extends: 1`, an override without `files`...), as messages. */
  problems: string[];
}

export interface Override extends ConfigBody {
  files: string[];
  excludedFiles: string[];
}

export interface TopConfig extends ConfigBody {
  /** `root`, or null when absent. */
  root: boolean | null;
  ignorePatterns: string[];
}

/** One option of a JavaScript config. */
export interface ConfigOption {
  key: string;
  keyNode: SgNode;
  value: SgNode;
  pair: SgNode;
  /** The value when it is a literal. */
  staticValue: Static | undefined;
}

export interface LegacyConfig {
  /** Relative to the target. */
  file: string;
  dir: string;
  format: "js" | "cjs" | "yaml" | "json" | "eslintrc" | "package.json";
  /** How a JavaScript config exports: `commonjs` (`module.exports`) or `esm` (`export default`); null for the others. */
  moduleSyntax: "commonjs" | "esm" | null;
  /** The whole config reads without running anything (`values` and `config` are set). */
  static: boolean;
  /** Why it isn't static: code besides the export, values that aren't literals, YAML anchors... */
  unreadable: string | null;
  /** A JavaScript config holds nothing but its export (and "use strict"). True for the other formats. */
  standalone: boolean;
  /** The config as written, in source order. */
  values: Dict | null;
  /** The config, typed. */
  config: TopConfig | null;
  /** The exported object of a JavaScript config. */
  objectNode: SgNode | null;
  /** Its options; null when it has spreads, computed keys or shorthands. */
  options: ConfigOption[] | null;
  /** The file's comments, as written, in order. */
  comments: string[];
  hasErrors: boolean;
}

const asList = (v: Static | undefined, key: string, problems: string[]): string[] => {
  if (v === undefined || v === null) return [];
  const xs = Array.isArray(v) ? v : [v];
  if (xs.some((s) => typeof s !== "string" || !s)) {
    problems.push(`${key} is not a string or a list of strings`);
    return xs.filter((s): s is string => typeof s === "string" && !!s);
  }
  return xs as string[];
};

const isDict = (v: Static | undefined): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);

/** A rule's value read: severity and options. */
export function readRule(rule: string, value: Static): RuleSetting {
  const raw = Array.isArray(value) ? value[0] : value;
  const options = Array.isArray(value) ? value.slice(1) : [];
  const names: Severity[] = ["off", "warn", "error"];
  const severity = typeof raw === "number" ? (names[raw] ?? null) : typeof raw === "string" ? (names.find((n) => n === raw.toLowerCase()) ?? null) : null;
  return { rule, plugin: rulePlugin(rule), severity: Number.isInteger(raw) || typeof raw === "string" ? severity : null, options, value };
}

function readGlobal(v: Static): "readonly" | "writable" | "off" {
  if (v === true || v === "true" || v === "writable" || v === "writeable") return "writable";
  if (v === "off") return "off";
  return "readonly";
}

function readBody(values: Dict, keys: Set<string>, where: string): ConfigBody {
  const problems: string[] = [];
  const env: ConfigBody["env"] = {};
  if (isDict(values.env)) for (const [k, v] of Object.entries(values.env)) env[k] = v === true;
  else if (values.env !== undefined) problems.push(`${where}env is not an object`);
  const globals: ConfigBody["globals"] = {};
  if (isDict(values.globals)) for (const [k, v] of Object.entries(values.globals)) globals[k] = readGlobal(v);
  else if (values.globals !== undefined) problems.push(`${where}globals is not an object`);
  const rules: RuleSetting[] = [];
  if (isDict(values.rules)) for (const [k, v] of Object.entries(values.rules)) rules.push(readRule(k, v));
  else if (values.rules !== undefined && values.rules !== null) problems.push(`${where}rules is not an object`);
  const overrides: Override[] = [];
  if (Array.isArray(values.overrides)) {
    values.overrides.forEach((o, i) => {
      if (!isDict(o)) return problems.push(`${where}overrides[${i}] is not an object`);
      const body = readBody(o, OVERRIDE_KEYS, `${where}overrides[${i}].`);
      const own: string[] = [];
      const files = asList(o.files, `${where}overrides[${i}].files`, own);
      if (!files.length) own.push(`${where}overrides[${i}] has no files`);
      const excludedFiles = asList(o.excludedFiles, `${where}overrides[${i}].excludedFiles`, own);
      problems.push(...own, ...body.problems);
      overrides.push({ ...body, files, excludedFiles });
    });
  } else if (values.overrides !== undefined) problems.push(`${where}overrides is not a list`);
  const parser = typeof values.parser === "string" ? readParser(values.parser) : null;
  if (values.parser !== undefined && values.parser !== null && !parser) problems.push(`${where}parser is not a string`);
  const bool = (k: string) => (typeof values[k] === "boolean" ? (values[k] as boolean) : null);
  return {
    env,
    globals,
    extends: asList(values.extends, `${where}extends`, problems).map(readExtends),
    plugins: asList(values.plugins, `${where}plugins`, problems).map(readPlugin),
    parser,
    parserOptions: isDict(values.parserOptions) ? values.parserOptions : null,
    processor: typeof values.processor === "string" ? values.processor : null,
    rules,
    settings: isDict(values.settings) ? values.settings : null,
    overrides,
    noInlineConfig: bool("noInlineConfig"),
    reportUnusedDisableDirectives: bool("reportUnusedDisableDirectives"),
    unknownKeys: Object.keys(values).filter((k) => !keys.has(k)),
    problems,
  };
}

/** A config's values, typed. */
export function readValues(values: Dict): TopConfig {
  const body = readBody(values, TOP_KEYS, "");
  const problems = [...body.problems];
  const ignorePatterns = asList(values.ignorePatterns, "ignorePatterns", problems);
  return { ...body, problems, root: typeof values.root === "boolean" ? values.root : null, ignorePatterns };
}

function formatOf(name: string): LegacyConfig["format"] {
  if (name === "package.json") return "package.json";
  if (name === ".eslintrc") return "eslintrc";
  if (name.endsWith(".json")) return "json";
  if (/\.ya?ml$/.test(name)) return "yaml";
  return name.endsWith(".cjs") ? "cjs" : "js";
}

const isDirective = (n: SgNode) => n.kind() === "expression_statement" && named(n)[0]?.kind() === "string" && /^["']use strict["']$/.test(named(n)[0].text());

/** The exported object (or value) of a JavaScript config, how it exports, and whether the file holds nothing else. */
export function exportedConfig(root: SgNode): { value: SgNode | null; moduleSyntax: "commonjs" | "esm" | null; standalone: boolean } {
  const top = named(root).filter((n) => !isDirective(n));
  for (const statement of top) {
    if (statement.kind() === "export_statement" && statement.children().some((c) => c.kind() === "default")) {
      let value = unwrap(statement.field("value") ?? named(statement)[0]);
      if (value?.kind() === "identifier") {
        const id = value.text();
        const decl = top.flatMap((n) => (n.kind() === "lexical_declaration" || n.kind() === "variable_declaration" ? named(n) : [])).find((d) => d.field("name")?.text() === id);
        return { value: unwrap(decl?.field("value")), moduleSyntax: "esm", standalone: false };
      }
      return { value, moduleSyntax: "esm", standalone: top.length === 1 };
    }
    if (statement.kind() !== "expression_statement") continue;
    const a = named(statement)[0];
    if (a?.kind() === "assignment_expression" && /^module\s*\.\s*exports$/.test(a.field("left")?.text() ?? "")) {
      return { value: unwrap(a.field("right")), moduleSyntax: "commonjs", standalone: top.length === 1 };
    }
  }
  return { value: null, moduleSyntax: top.some((n) => n.kind() === "import_statement" || n.kind() === "export_statement") ? "esm" : top.length ? "commonjs" : null, standalone: false };
}

function comments(root: SgNode): string[] {
  return walk(root)
    .flatMap((n) => [n, ...n.children().filter((c) => !c.isNamed())])
    .filter((n) => n.kind() === "comment")
    .sort((a, b) => a.range().start.index - b.range().start.index)
    .map((n) => n.text());
}

/** Read one legacy config file (or package.json's "eslintConfig"). */
export function readConfig(file: string): LegacyConfig {
  const name = file.split("/").at(-1) ?? file;
  const format = formatOf(name);
  const base = { file, dir: dirOf(file), format, objectNode: null, options: null };
  if (format === "package.json") {
    try {
      const json = JSON.parse(files.read(file));
      const values = json?.eslintConfig;
      if (!isDict(values)) return { ...base, moduleSyntax: null, static: false, unreadable: 'no "eslintConfig" object', standalone: true, values: null, config: null, comments: [], hasErrors: false };
      return { ...base, moduleSyntax: null, static: true, unreadable: null, standalone: true, values, config: readValues(values), comments: [], hasErrors: false };
    } catch {
      return { ...base, moduleSyntax: null, static: false, unreadable: "invalid JSON", standalone: true, values: null, config: null, comments: [], hasErrors: true };
    }
  }
  const root = rootOf(file);
  const all = walk(root);
  const hasErrors = all.some((n) => n.kind() === "ERROR");
  const found = comments(root);
  const result = (values: Dict | null, unreadable: string | null, extra: Partial<LegacyConfig> = {}): LegacyConfig => ({
    ...base,
    moduleSyntax: null,
    standalone: true,
    ...extra,
    static: !!values && !unreadable,
    unreadable,
    values,
    config: values ? readValues(values) : null,
    comments: found,
    hasErrors,
  });
  if (hasErrors) return result(null, "syntax errors");
  if (format === "js" || format === "cjs") {
    const { value, moduleSyntax, standalone } = exportedConfig(root);
    const extra: Partial<LegacyConfig> = { moduleSyntax, standalone };
    if (!value) return result(null, "no exported config", extra);
    if (value.kind() !== "object") return result(null, `the export isn't an object literal: ${value.text().slice(0, 40)}`, extra);
    extra.objectNode = value;
    const entries = named(value);
    if (entries.every((p) => p.kind() === "pair" && keyName(p.field("key")) !== null)) {
      extra.options = entries.map((pair) => {
        const keyNode = pair.field("key")!;
        const v = pair.field("value")!;
        let staticValue: Static | undefined;
        try {
          staticValue = jsValue(v);
        } catch {
          staticValue = undefined;
        }
        return { key: keyName(keyNode)!, keyNode, value: v, pair, staticValue };
      });
    }
    try {
      const values = jsValue(value) as Dict;
      return result(values, standalone ? null : "the file runs code besides exporting the config", extra);
    } catch (e) {
      if (!(e instanceof Unreadable)) throw e;
      return result(null, e.message, extra);
    }
  }
  try {
    const values = format === "json" ? jsonValue(root) : yamlValue(root);
    if (!isDict(values)) return result(null, "the config isn't an object");
    return result(values, null);
  } catch (e) {
    if (!(e instanceof Unreadable)) throw e;
    return result(null, e.message);
  }
}

/** Whether `dir`'s package.json has an "eslintConfig" key. */
export function packageJsonConfigIn(dir: string): boolean {
  const raw = readText(join(dir, "package.json"));
  if (!raw) return false;
  try {
    const json = JSON.parse(raw);
    return !!json && typeof json === "object" && Object.hasOwn(json, "eslintConfig");
  } catch {
    return false;
  }
}

/** The legacy configs in `dir`, in ESLint's order (the first is the one ESLint 8 uses). */
export function configFilesIn(dir: string): string[] {
  return CONFIG_NAMES.map((n) => join(dir, n)).filter((p) => (p.endsWith("package.json") ? packageJsonConfigIn(dirOf(p)) : readText(p) !== undefined));
}

const skipped = (path: string) => path.split("/").some((s) => SKIP_DIRS.includes(s));

/** Every legacy config in the target (package.json with "eslintConfig" included), outside node_modules, dist, build... */
export function findConfigFiles(): string[] {
  const out = new Set<string>();
  for (const name of CONFIG_NAMES) {
    let found: string[] = [];
    try {
      found = files.list(`**/${name}`);
    } catch {
      found = [];
    }
    for (const f of found) if ((f.split("/").at(-1) === name) && !skipped(f) && (name !== "package.json" || packageJsonConfigIn(dirOf(f)))) out.add(f);
  }
  return [...out].sort();
}

export interface IgnoreFile {
  file: string;
  /** The patterns, as written: blank lines and `#` comments left out, trailing spaces trimmed. */
  patterns: string[];
}

/** `dir`'s .eslintignore, or null. */
export function ignoreFileIn(dir: string): IgnoreFile | null {
  const file = join(dir, ".eslintignore");
  const text = readText(file);
  if (text === undefined) return null;
  return { file, patterns: text.split(/\r?\n/).map((s) => s.trimEnd()).filter((s) => s && !s.startsWith("#")) };
}

export { isPath };
