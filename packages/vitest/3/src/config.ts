// vitest.config.* and vite.config.*: the `test` block, and whether globals are on.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, named, objectEntries, readText, returnedExpression, rootOf, stringValue, topLevel, tryStatic, unwrap, type Static } from "./ast.ts";

export const CONFIG_EXTENSIONS = ["ts", "mts", "cts", "js", "mjs", "cjs"];
/** Config file names, in the order Vitest picks them: vitest.config.* before vite.config.*. */
export const CONFIG_NAMES = [
  ...CONFIG_EXTENSIONS.map((e) => `vitest.config.${e}`),
  ...CONFIG_EXTENSIONS.map((e) => `vite.config.${e}`),
];

/** One `test` option of a config. */
export interface ConfigOption {
  key: string;
  keyNode: SgNode;
  value: SgNode;
  pair: SgNode;
  staticValue: Static | undefined;
}

export interface VitestConfig {
  /** The config file, relative to the target. */
  file: string;
  /** `vitest` for vitest.config.*, `vite` for vite.config.*. */
  kind: "vitest" | "vite";
  /** The object the file exports (inside `defineConfig(...)`), when the model can find it. */
  configNode: SgNode | null;
  /** The `test: { ... }` object. */
  testNode: SgNode | null;
  /** The `test` object's options; null when it has spreads or computed keys. */
  options: ConfigOption[] | null;
  /** `test.globals`: true, false, or null when unset or not a literal. */
  globals: boolean | null;
  /** Why the model couldn't read the config, when it couldn't. */
  unreadable: string | null;
}

/** The config file in `dir` Vitest would load, or null. */
export function configFileIn(dir: string): string | null {
  const base = dir === "." || dir === "" ? "" : `${dir}/`;
  for (const name of CONFIG_NAMES) if (readText(base + name) !== undefined) return base + name;
  return null;
}

/** The exported config object of a config file's root. */
export function exportedObject(root: SgNode): SgNode | null {
  for (const statement of topLevel(root)) {
    let value: SgNode | null = null;
    if (statement.kind() === "export_statement" && statement.children().some((c) => c.kind() === "default")) value = statement.field("value") ?? statement.field("declaration");
    else if (statement.kind() === "expression_statement") {
      const a = named(statement)[0];
      if (a?.kind() === "assignment_expression" && a.field("left")?.text() === "module.exports") value = a.field("right");
    }
    if (value) return objectOf(value, root);
  }
  return null;
}

function objectOf(node: SgNode | null, root: SgNode, depth = 0): SgNode | null {
  const value = unwrap(node);
  if (!value || depth > 4) return null;
  if (value.kind() === "object") return value;
  if (value.kind() === "call_expression") {
    const name = value.field("function")?.text();
    if (name === "defineConfig" || name === "defineProject") return objectOf(callArgs(value)[0] ?? null, root, depth + 1);
    if (name === "mergeConfig") return objectOf(callArgs(value)[1] ?? null, root, depth + 1);
    return null;
  }
  if (value.kind() === "arrow_function" || value.kind() === "function_expression") return objectOf(returnedExpression(value), root, depth + 1);
  if (value.kind() === "identifier") {
    for (const statement of topLevel(root)) {
      if (statement.kind() !== "lexical_declaration" && statement.kind() !== "variable_declaration") continue;
      for (const d of named(statement)) if (d.kind() === "variable_declarator" && d.field("name")?.text() === value.text()) return objectOf(d.field("value"), root, depth + 1);
    }
  }
  return null;
}

export function readConfig(file: string): VitestConfig {
  const kind = /(^|\/)vitest\.config\./.test(file) ? "vitest" : "vite";
  const root = rootOf(file);
  const configNode = exportedObject(root);
  const base: VitestConfig = { file, kind, configNode, testNode: null, options: null, globals: null, unreadable: null };
  if (!configNode) return { ...base, unreadable: "no exported config object" };
  const entries = objectEntries(configNode);
  const testPair = entries?.find((e) => e.key === "test") ?? null;
  const testNode = unwrap(testPair?.value);
  if (!testNode) return entries ? base : { ...base, unreadable: "the config object has spreads or computed keys" };
  if (testNode.kind() !== "object") return { ...base, testNode, unreadable: "`test` isn't an object literal" };
  const options = objectEntries(testNode)?.map((e) => ({ ...e, staticValue: tryStatic(e.value) })) ?? null;
  const globals = options?.find((o) => o.key === "globals")?.staticValue;
  return { ...base, testNode, options, globals: typeof globals === "boolean" ? globals : null, unreadable: options ? null : "`test` has spreads or computed keys" };
}
