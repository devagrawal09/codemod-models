// Flat config files (eslint.config.*), read: the exported array, its wrapper, its config objects, imports and FlatCompat.

import type { SgNode } from "codemod/ast-grep";
import { dirOf, entriesOf, join, keyName, named, readText, rootOf, stringValue, tryStatic, unwrap, type Dict, type Entry, type Static } from "./ast.ts";

/** The names ESLint 9 looks for, first match wins. */
export const CONFIG_NAMES = ["eslint.config.js", "eslint.config.mjs", "eslint.config.cjs", "eslint.config.ts", "eslint.config.mts", "eslint.config.cts"];
/** The keys a config object may have. */
export const OBJECT_KEYS = new Set(["name", "basePath", "files", "ignores", "extends", "language", "languageOptions", "linterOptions", "processor", "plugins", "rules", "settings"]);
/** Where `defineConfig` and `globalIgnores` come from. */
export const HELPER_MODULES = ["eslint/config", "@eslint/config-helpers"];
/** typescript-eslint's `config()` wrapper module. */
export const TSESLINT_MODULE = "typescript-eslint";
/** FlatCompat's module. */
export const ESLINTRC_MODULE = "@eslint/eslintrc";

export type Severity = "off" | "warn" | "error";

/** An import or require of a module. */
export interface Binding {
  local: string;
  source: string;
  /** The export: `default`, `*` (namespace or a whole `require()`), or a name. */
  imported: string;
  kind: "import" | "require";
  /** The import or declaration statement. */
  statement: SgNode;
}

export interface FlatRule {
  rule: string;
  /** The plugin prefix (`react` for `react/jsx-key`); null for core rules. */
  plugin: string | null;
  /** Null when the value isn't a literal severity. */
  severity: Severity | null;
  options: Static[];
  /** The value when it is a literal. */
  value: Static | undefined;
  pair: SgNode;
  valueNode: SgNode;
}

/** One config object literal. */
export interface ConfigObject {
  node: SgNode;
  /** Its pairs by key (shorthands included). */
  entries: Entry[];
  /** It has spreads, computed keys or methods too. */
  opaque: boolean;
  name: string | null;
  /** `files` as written when literal (strings, or arrays of strings for AND patterns); null when absent or not literal. */
  files: (string | string[])[] | null;
  ignores: string[] | null;
  /** Only `ignores` (and `name`): ignores that apply to the whole run. */
  globalIgnores: boolean;
  rules: FlatRule[];
  /** `rules` has spreads or isn't an object literal. */
  rulesOpaque: boolean;
  /** Plugin prefixes and the expressions they map to. */
  plugins: { prefix: string; value: SgNode }[];
  /** Values of the other keys, as nodes. */
  languageOptions: SgNode | null;
  linterOptions: SgNode | null;
  settings: SgNode | null;
  /** Keys a config object doesn't take. */
  unknownKeys: string[];
}

export type FlatCompatMethod = "config" | "extends" | "plugins" | "env";

export interface FlatCompatCall {
  node: SgNode;
  method: FlatCompatMethod | string;
  args: SgNode[];
  /** The arguments when they are literals. */
  values: Static[] | undefined;
}

/** A `new FlatCompat({...})` and the calls on it. */
export interface FlatCompatUse {
  local: string;
  node: SgNode;
  options: SgNode | null;
  calls: FlatCompatCall[];
}

/** One element of the exported config array (nested arrays flattened). */
export interface FlatElement {
  node: SgNode;
  index: number;
  /** `object` literal, `spread` (`...x`), `reference` (`js.configs.recommended`), `call` (`globalIgnores([...])`), `other`. */
  kind: "object" | "spread" | "reference" | "call" | "other";
  object: ConfigObject | null;
  /** For a spread: the spread expression. */
  target: SgNode | null;
  /** The FlatCompat call it is or spreads. */
  compat: FlatCompatCall | null;
  /** `globalIgnores([...])` patterns. */
  globalIgnores: string[] | null;
}

export interface FlatConfigFile {
  file: string;
  dir: string;
  format: "js" | "mjs" | "cjs" | "ts" | "mts" | "cts";
  /** How the file loads: by extension, else by its syntax. */
  moduleSyntax: "esm" | "commonjs";
  /** The exported expression (followed through a top-level const). */
  exportNode: SgNode | null;
  /** `array` (a literal), `defineConfig`, `tseslint.config`, or null. */
  wrapper: "array" | "defineConfig" | "tseslint.config" | null;
  /** The array, or the wrapper call's arguments: where elements go. */
  listNode: SgNode | null;
  elements: FlatElement[];
  imports: Binding[];
  compat: FlatCompatUse[];
  /** Why the elements couldn't be read, or null. */
  unreadable: string | null;
  hasErrors: boolean;
}

const SEVERITIES: Severity[] = ["off", "warn", "error"];

export function readSeverity(value: Static | undefined): Severity | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw === "number") return SEVERITIES[raw] ?? null;
  if (typeof raw === "string") return SEVERITIES.find((s) => s === raw) ?? null;
  return null;
}

export function rulePlugin(rule: string): string | null {
  const slash = rule.lastIndexOf("/");
  return slash < 0 ? null : rule.slice(0, slash);
}

/** The imports and top-level requires of a file. */
export function bindingsIn(root: SgNode): Binding[] {
  const out: Binding[] = [];
  for (const statement of named(root)) {
    if (statement.kind() === "import_statement") {
      const source = stringValue(statement.field("source"));
      if (source === null) continue;
      const clause = statement.children().find((c) => c.kind() === "import_clause");
      for (const part of named(clause)) {
        if (part.kind() === "identifier") out.push({ local: part.text(), source, imported: "default", kind: "import", statement });
        else if (part.kind() === "namespace_import") out.push({ local: named(part)[0]?.text() ?? "", source, imported: "*", kind: "import", statement });
        else if (part.kind() === "named_imports")
          for (const spec of named(part)) {
            const name = spec.field("name")?.text() ?? "";
            out.push({ local: spec.field("alias")?.text() ?? name, source, imported: name, kind: "import", statement });
          }
      }
      continue;
    }
    if (statement.kind() !== "lexical_declaration" && statement.kind() !== "variable_declaration") continue;
    for (const d of named(statement)) {
      const value = unwrap(d.field("value"));
      if (value?.kind() !== "call_expression" || value.field("function")?.text() !== "require") continue;
      const source = stringValue(named(value.field("arguments"))[0]);
      const name = d.field("name");
      if (source === null || !name) continue;
      if (name.kind() === "identifier") out.push({ local: name.text(), source, imported: "*", kind: "require", statement });
      else if (name.kind() === "object_pattern")
        for (const p of named(name)) {
          if (p.kind() === "shorthand_property_identifier_pattern") out.push({ local: p.text(), source, imported: p.text(), kind: "require", statement });
          else if (p.kind() === "pair_pattern") out.push({ local: p.field("value")?.text() ?? "", source, imported: keyName(p.field("key")) ?? "", kind: "require", statement });
        }
    }
  }
  return out;
}

function readObject(node: SgNode): ConfigObject {
  const { entries, opaque } = entriesOf(node);
  const get = (k: string) => entries.find((e) => e.key === k)?.value ?? null;
  const filesValue = tryStatic(get("files"));
  const ignoresValue = tryStatic(get("ignores"));
  const rulesNode = unwrap(get("rules"));
  const rules: FlatRule[] = [];
  let rulesOpaque = !!rulesNode && rulesNode.kind() !== "object";
  if (rulesNode?.kind() === "object") {
    const r = entriesOf(rulesNode);
    rulesOpaque = r.opaque;
    for (const e of r.entries) {
      const value = tryStatic(e.value);
      rules.push({ rule: e.key, plugin: rulePlugin(e.key), severity: readSeverity(value), options: Array.isArray(value) ? value.slice(1) : [], value, pair: e.pair, valueNode: e.value });
    }
  }
  const pluginsNode = unwrap(get("plugins"));
  const plugins = pluginsNode?.kind() === "object" ? entriesOf(pluginsNode).entries.map((e) => ({ prefix: e.key, value: e.value })) : [];
  const keys = entries.map((e) => e.key);
  return {
    node,
    entries,
    opaque,
    name: stringValue(get("name")),
    files: Array.isArray(filesValue) && filesValue.every((f) => typeof f === "string" || (Array.isArray(f) && f.every((g) => typeof g === "string"))) ? (filesValue as (string | string[])[]) : null,
    ignores: Array.isArray(ignoresValue) && ignoresValue.every((f) => typeof f === "string") ? (ignoresValue as string[]) : null,
    globalIgnores: !opaque && keys.includes("ignores") && keys.every((k) => k === "ignores" || k === "name"),
    rules,
    rulesOpaque,
    plugins,
    languageOptions: get("languageOptions"),
    linterOptions: get("linterOptions"),
    settings: get("settings"),
    unknownKeys: keys.filter((k) => !OBJECT_KEYS.has(k)),
  };
}

/** FlatCompat instances in a file and the calls made on them. */
export function compatUsesIn(root: SgNode, imports: Binding[]): FlatCompatUse[] {
  const classes = imports.filter((b) => b.source === ESLINTRC_MODULE && (b.imported === "FlatCompat" || b.imported === "*"));
  if (!classes.length) return [];
  const isCompatClass = (ctor: SgNode | null) => {
    const t = ctor?.text() ?? "";
    return classes.some((b) => (b.imported === "*" ? t === `${b.local}.FlatCompat` : t === b.local));
  };
  const out: FlatCompatUse[] = [];
  for (const d of root.findAll({ rule: { kind: "variable_declarator" } })) {
    const value = unwrap(d.field("value"));
    if (value?.kind() !== "new_expression" || !isCompatClass(value.field("constructor"))) continue;
    const local = d.field("name")?.text() ?? "";
    const calls = root
      .findAll({ rule: { kind: "call_expression" } })
      .filter((c) => {
        const fn = c.field("function");
        return fn?.kind() === "member_expression" && fn.field("object")?.text() === local;
      })
      .map((c) => {
        const args = named(c.field("arguments"));
        const values = args.map(tryStatic);
        return { node: c, method: c.field("function")!.field("property")!.text(), args, values: values.every((v) => v !== undefined) ? (values as Static[]) : undefined };
      });
    out.push({ local, node: value, options: named(value.field("arguments"))[0] ?? null, calls });
  }
  return out;
}

function exported(root: SgNode): { node: SgNode | null; moduleSyntax: "esm" | "commonjs" | null } {
  const top = named(root);
  const follow = (n: SgNode | null): SgNode | null => {
    const v = unwrap(n);
    if (v?.kind() !== "identifier") return v;
    const decl = top.flatMap((s) => (s.kind() === "lexical_declaration" || s.kind() === "variable_declaration" ? named(s) : [])).find((d) => d.field("name")?.text() === v.text());
    return decl ? unwrap(decl.field("value")) : v;
  };
  for (const s of top) {
    if (s.kind() === "export_statement" && s.children().some((c) => c.kind() === "default")) return { node: follow(s.field("value") ?? named(s).find((c) => c.kind() !== "decorator") ?? null), moduleSyntax: "esm" };
    if (s.kind() === "expression_statement") {
      const a = named(s)[0];
      if (a?.kind() === "assignment_expression" && /^module\s*\.\s*exports$/.test(a.field("left")?.text() ?? "")) return { node: follow(a.field("right")), moduleSyntax: "commonjs" };
    }
  }
  return { node: null, moduleSyntax: top.some((s) => s.kind() === "import_statement" || s.kind() === "export_statement") ? "esm" : null };
}

/** Read a flat config file's root (or the root of `node`'s file). */
export function readFlatConfig(root: SgNode, file: string): FlatConfigFile {
  const name = file.split("/").at(-1) ?? file;
  const ext = (/\.([cm]?[jt]s)$/.exec(name)?.[1] ?? "js") as FlatConfigFile["format"];
  const hasErrors = !!root.find({ rule: { kind: "ERROR" } });
  const imports = bindingsIn(root);
  const compat = compatUsesIn(root, imports);
  const { node, moduleSyntax } = exported(root);
  const byExt = ext.startsWith("m") ? "esm" : ext.startsWith("c") ? "commonjs" : null;
  const base: FlatConfigFile = {
    file,
    dir: dirOf(file),
    format: ext,
    moduleSyntax: byExt ?? moduleSyntax ?? "commonjs",
    exportNode: node,
    wrapper: null,
    listNode: null,
    elements: [],
    imports,
    compat,
    unreadable: null,
    hasErrors,
  };
  if (!node) return { ...base, unreadable: "no exported config" };
  let list: SgNode | null = null;
  if (node.kind() === "array") {
    base.wrapper = "array";
    list = node;
  } else if (node.kind() === "call_expression") {
    const fn = node.field("function");
    const helper = (n: string) => imports.find((b) => b.local === n && HELPER_MODULES.includes(b.source) && b.imported === "defineConfig");
    const ts = fn?.kind() === "member_expression" && fn.field("property")?.text() === "config" && imports.some((b) => b.local === fn.field("object")?.text() && b.source === TSESLINT_MODULE);
    if (fn?.kind() === "identifier" && helper(fn.text())) base.wrapper = "defineConfig";
    else if (ts) base.wrapper = "tseslint.config";
    if (base.wrapper) list = node.field("arguments");
  }
  if (!list) return { ...base, unreadable: `the export isn't an array or a defineConfig call: ${node.text().slice(0, 40)}` };
  base.listNode = list;
  const globalIgnoresNames = imports.filter((b) => HELPER_MODULES.includes(b.source) && b.imported === "globalIgnores").map((b) => b.local);
  const compatCalls = compat.flatMap((c) => c.calls);
  const sameNode = (a: SgNode, b: SgNode) => a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
  const elements: FlatElement[] = [];
  const visit = (n: SgNode) => {
    const v = unwrap(n)!;
    if (v.kind() === "array") return named(v).forEach(visit);
    const el: FlatElement = { node: n, index: elements.length, kind: "other", object: null, target: null, compat: null, globalIgnores: null };
    if (v.kind() === "object") {
      el.kind = "object";
      el.object = readObject(v);
    } else if (v.kind() === "spread_element") {
      el.kind = "spread";
      el.target = unwrap(named(v)[0]);
      el.compat = (el.target && compatCalls.find((c) => sameNode(c.node, el.target!))) ?? null;
    } else if (v.kind() === "call_expression") {
      el.kind = "call";
      el.compat = compatCalls.find((c) => sameNode(c.node, v)) ?? null;
      const fn = v.field("function");
      if (fn?.kind() === "identifier" && globalIgnoresNames.includes(fn.text())) {
        const patterns = tryStatic(named(v.field("arguments"))[0]);
        el.globalIgnores = Array.isArray(patterns) && patterns.every((p) => typeof p === "string") ? (patterns as string[]) : null;
      }
    } else if (v.kind() === "member_expression" || v.kind() === "identifier" || v.kind() === "subscript_expression") el.kind = "reference";
    elements.push(el);
  };
  named(list).forEach(visit);
  return { ...base, elements };
}

/** The flat config files in `dir`, in ESLint's order (the first wins). */
export function configFilesIn(dir: string): string[] {
  return CONFIG_NAMES.map((n) => join(dir, n)).filter((p) => readText(p) !== undefined);
}

/** A flat config file by path. */
export function readFlatConfigFile(file: string): FlatConfigFile {
  return readFlatConfig(rootOf(file), file);
}

export type { Dict };
