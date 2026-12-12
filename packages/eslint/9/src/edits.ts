// Flat config edits: elements, rules, ignores, imports, and whole new config files.

import type { SgNode } from "codemod/ast-grep";
import { ensureImport as ensureEsmImport, freshName, insertAfter, insertBefore, replace } from "codemod/ast-edit";
import { createFile } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { join, named, propertyKey, unwrap, type Static } from "./ast.ts";
import { bindingsIn, ESLINTRC_MODULE, HELPER_MODULES, type ConfigObject, type FlatConfigFile } from "./config.ts";

/** One import a new config file starts with. */
export interface ImportSpec {
  from: string;
  /** The default import (the whole module for `require`). */
  default?: string;
  named?: string[];
}

export interface ConfigFileSpec {
  moduleSyntax: "esm" | "commonjs";
  /** Comment lines on top (each gets `// `). */
  header?: string[];
  imports?: ImportSpec[];
  /** Statements between the imports and the export, as source. */
  statements?: string[];
  /** The config array's elements, as source (`{ ... }`, `...compat.config({...})`). */
  elements: string[];
  /** `array` (the default) or `defineConfig([...])` (imported from `eslint/config`). */
  wrapper?: "array" | "defineConfig";
}

export function importText(spec: ImportSpec, moduleSyntax: "esm" | "commonjs"): string[] {
  const from = JSON.stringify(spec.from);
  const out: string[] = [];
  if (moduleSyntax === "esm") {
    const parts = [spec.default, spec.named?.length ? `{ ${spec.named.join(", ")} }` : undefined].filter(Boolean);
    out.push(`import ${parts.join(", ")} from ${from};`);
  } else {
    if (spec.default) out.push(`const ${spec.default} = require(${from});`);
    if (spec.named?.length) out.push(`const { ${spec.named.join(", ")} } = require(${from});`);
  }
  return out;
}

/** A whole flat config file's text: header comments, imports, statements, then the exported array. */
export function configFileText(spec: ConfigFileSpec): string {
  const imports = [...(spec.imports ?? [])];
  if (spec.wrapper === "defineConfig" && !imports.some((i) => i.named?.includes("defineConfig"))) imports.push({ from: HELPER_MODULES[0], named: ["defineConfig"] });
  const lines: string[] = [...(spec.header ?? []).map((l) => `// ${l}`)];
  if (imports.length) lines.push(...imports.flatMap((i) => importText(i, spec.moduleSyntax)), "");
  if (spec.statements?.length) lines.push(...spec.statements, "");
  const open = spec.wrapper === "defineConfig" ? "defineConfig([" : "[";
  lines.push(`${spec.moduleSyntax === "esm" ? "export default" : "module.exports ="} ${open}`);
  for (const e of spec.elements) lines.push(`  ${e.replace(/\n/g, "\n  ")},`);
  lines.push(spec.wrapper === "defineConfig" ? "]);" : "];", "");
  return lines.join("\n");
}

/** Create `eslint.config.js` (or `name`) in `dir`. */
export function createConfig(dir: string, spec: ConfigFileSpec, name = "eslint.config.js"): CommitChange[] {
  return [createFile(join(dir, name), configFileText(spec))];
}

/**
 * The imports and statements that set up FlatCompat as `compat`, with
 * `@eslint/js` for `eslint:recommended` and `eslint:all`. The base
 * directory is `__dirname` (CommonJS) or `import.meta.dirname` (ESM) unless
 * `baseDirectory` gives an expression and the imports it needs.
 */
export function flatCompatSetup(moduleSyntax: "esm" | "commonjs", baseDirectory?: { expression: string; imports: ImportSpec[] }): { imports: ImportSpec[]; statements: string[] } {
  const base = baseDirectory ?? { expression: moduleSyntax === "esm" ? "import.meta.dirname" : "__dirname", imports: [] };
  return {
    imports: [...base.imports, { from: ESLINTRC_MODULE, named: ["FlatCompat"] }, { from: "@eslint/js", default: "js" }],
    statements: [`const baseDirectory = ${base.expression};`, "const compat = new FlatCompat({\n  baseDirectory,\n  recommendedConfig: js.configs.recommended,\n  allConfig: js.configs.all,\n});"],
  };
}

/** `{ ignores: [...] }`, the global ignores element. */
export function ignoresText(patterns: string[]): string {
  return `{ ignores: ${JSON.stringify(patterns)} }`;
}

/** `...compat.<method>(<value as JSON>)`. */
export function compatCallText(method: "config" | "extends" | "plugins" | "env", value: Static, local = "compat"): string {
  return `...${local}.${method}(${JSON.stringify(value, null, 2)})`;
}

/** Add an element after the last one (or as the only one). */
export function appendElement(config: FlatConfigFile, text: string): CommitChange[] {
  const list = config.listNode;
  if (!list) throw new Error(`eslint: ${config.file}: ${config.unreadable ?? "no config array"}`);
  const items = named(list);
  if (items.length) return [insertAfter(items.at(-1)!, text)];
  return [replace(list, config.wrapper === "array" ? `[\n  ${text.replace(/\n/g, "\n  ")},\n]` : `([\n  ${text.replace(/\n/g, "\n  ")},\n])`)];
}

/** Add an element before the first one. */
export function prependElement(config: FlatConfigFile, text: string): CommitChange[] {
  const items = named(config.listNode);
  if (!items.length) return appendElement(config, text);
  return [insertBefore(items[0], text)];
}

/** A pair added after an object's last pair (insertAfter doesn't take object members as list items). */
function afterPair(last: SgNode, text: string): CommitChange {
  return replace(last, `${last.text()}, ${text}`);
}

/** Set a rule in a config object: replace its value, add it to `rules`, or add `rules`. */
export function setRule(object: ConfigObject, rule: string, valueText: string): CommitChange[] {
  const existing = object.rules.find((r) => r.rule === rule);
  if (existing) return [replace(existing.valueNode, valueText)];
  const pair = `${propertyKey(rule)}: ${valueText}`;
  const rules = unwrap(object.entries.find((e) => e.key === "rules")?.value);
  if (rules?.kind() === "object") {
    const last = named(rules).at(-1);
    return [last ? afterPair(last, pair) : replace(rules, `{ ${pair} }`)];
  }
  if (rules) throw new Error(`eslint: rules isn't an object literal: ${rules.text().slice(0, 40)}`);
  const last = named(object.node).at(-1);
  return [last ? afterPair(last, `rules: { ${pair} }`) : replace(object.node, `{ rules: { ${pair} } }`)];
}

/** Set a key of a config object (`languageOptions`, `settings`, ...) to `valueText`. */
export function setKey(object: ConfigObject, key: string, valueText: string): CommitChange[] {
  const existing = object.entries.find((e) => e.key === key);
  if (existing) return [replace(existing.value, valueText)];
  const last = named(object.node).at(-1);
  const pair = `${propertyKey(key)}: ${valueText}`;
  return [last ? afterPair(last, pair) : replace(object.node, `{ ${pair} }`)];
}

/** Add global ignore patterns: to the first global ignores object (or `globalIgnores()` call) with a literal list, else as a new first element. */
export function addIgnores(config: FlatConfigFile, patterns: string[]): CommitChange[] {
  for (const el of config.elements) {
    const list = el.object?.globalIgnores && el.object.ignores ? unwrap(el.object.entries.find((e) => e.key === "ignores")!.value) : el.globalIgnores ? unwrap(named(unwrap(el.node)!.field("arguments"))[0]) : null;
    if (list?.kind() !== "array") continue;
    const have = el.object?.ignores ?? el.globalIgnores ?? [];
    const missing = patterns.filter((p) => !have.includes(p));
    if (!missing.length) return [];
    const last = named(list).at(-1);
    const items = missing.map((p) => JSON.stringify(p)).join(", ");
    return [last ? replace(last, `${last.text()}, ${items}`) : replace(list, `[${items}]`)];
  }
  return prependElement(config, ignoresText(patterns));
}

/**
 * Make a module's default (or named) export available in a flat config
 * file: an import in ESM, a `require` in CommonJS. Returns the local name
 * and the changes (none when the file has it already).
 */
export function ensureImport(config: FlatConfigFile, root: SgNode, request: { from: string; default?: string; name?: string }): { name: string; changes: CommitChange[] } {
  const want = request.name ?? "default";
  const have = config.imports.find((b) => b.source === request.from && (b.imported === want || (want === "default" && b.kind === "require" && b.imported === "*")));
  if (have) return { name: have.local, changes: [] };
  if (config.moduleSyntax === "esm") {
    const { name, edit } = ensureEsmImport(root, request.name ? { from: request.from, name: request.name } : { from: request.from, default: request.default ?? "x" });
    return { name, changes: edit ? [edit] : [] };
  }
  const local = freshName(root, request.name ?? request.default ?? "x");
  const text = request.name ? `const { ${request.name === local ? local : `${request.name}: ${local}`} } = require(${JSON.stringify(request.from)});` : `const ${local} = require(${JSON.stringify(request.from)});`;
  const requires = bindingsIn(root).filter((b) => b.kind === "require");
  const top = named(root);
  if (requires.length) return { name: local, changes: [insertAfter(requires.at(-1)!.statement, text)] };
  const first = top.find((s) => !(s.kind() === "expression_statement" && /^["']use strict["']/.test(s.text())));
  return { name: local, changes: [first ? insertBefore(first, text) : replace(root, `${root.text()}${text}\n`)] };
}
