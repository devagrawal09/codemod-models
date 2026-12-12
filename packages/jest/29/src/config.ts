// jest.config.* and package.json "jest": the options, read statically.

import type { SgNode } from "codemod/ast-grep";
import { named, objectEntries, readText, rootOf, stringValue, tryStatic, unwrap, walk, type Static } from "./ast.ts";

export const CONFIG_NAMES = ["jest.config.js", "jest.config.cjs", "jest.config.mjs", "jest.config.ts", "jest.config.cts", "jest.config.mts", "jest.config.json"];

/** One option of a JS or TS config. */
export interface ConfigOption {
  key: string;
  keyNode: SgNode;
  value: SgNode;
  pair: SgNode;
  /** The value when it is a literal. */
  staticValue: Static | undefined;
}

export interface JestConfig {
  /** The config file (jest.config.* or package.json), relative to the target. */
  file: string;
  format: "js" | "ts" | "json" | "package.json";
  /** The exported config object (JS and TS configs). */
  objectNode: SgNode | null;
  /** The object's options (JS and TS); null when it has spreads, computed keys or shorthands. */
  options: ConfigOption[] | null;
  /** Every option's value when the whole config is literal; null otherwise. */
  values: { [key: string]: Static } | null;
  /**
   * The file holds nothing but the config: `module.exports = {...}`,
   * `export default {...}`, or one `const` exported by default with only
   * type imports from `jest` or `ts-jest` besides.
   */
  standalone: boolean;
  /** The file's comments, in order (JS and TS). */
  comments: string[];
  /** Syntax errors in the file. */
  hasErrors: boolean;
  /** Why the model couldn't read the config, when it couldn't. */
  unreadable: string | null;
}

/** The jest.config.* files in `dir`. */
export function configFilesIn(dir: string): string[] {
  const base = dir === "." || dir === "" ? "" : `${dir}/`;
  return CONFIG_NAMES.map((n) => base + n).filter((p) => readText(p) !== undefined);
}

/** Whether `dir`'s package.json has a "jest" key. */
export function packageJsonConfigIn(dir: string): boolean {
  const raw = readText(`${dir === "." || dir === "" ? "" : `${dir}/`}package.json`);
  if (!raw) return false;
  try {
    const json = JSON.parse(raw);
    return !!json && typeof json === "object" && Object.hasOwn(json, "jest");
  } catch {
    return false;
  }
}

const TYPE_IMPORT = /^import\s*\{\s*type\s+[\w$]+\s*\}\s*from\s*['"](?:ts-jest|jest)['"]\s*;?$|^import\s+type\s+[\s\S]+\bfrom\s*['"](?:ts-jest|jest)['"]\s*;?$/;

/** The exported config object of a JS/TS config, and whether the file holds nothing else. */
export function exportedConfig(file: SgNode): { object: SgNode | null; standalone: boolean } {
  const top = named(file);
  const exported = top.filter((n) => n.kind() === "export_statement" && n.children().some((c) => c.kind() === "default"));
  if (exported.length === 1) {
    const value = unwrap(exported[0].field("value"));
    if (value?.kind() === "object") return { object: value, standalone: top.length === 1 };
    if (value?.kind() === "identifier") {
      const declarations = top.filter((n) => n.kind() === "lexical_declaration" && n.children().some((c) => c.kind() === "const"));
      const declarator = declarations.flatMap(named).find((d) => d.kind() === "variable_declarator" && d.field("name")?.text() === value.text());
      const object = unwrap(declarator?.field("value"));
      const standalone =
        declarations.length === 1 &&
        named(declarations[0]).length === 1 &&
        top.every((n) => (n.kind() === "import_statement" ? TYPE_IMPORT.test(n.text()) : n === declarations[0] || n === exported[0] || n.range().start.index === declarations[0].range().start.index || n.range().start.index === exported[0].range().start.index));
      return { object: object?.kind() === "object" ? object : null, standalone: standalone && object?.kind() === "object" };
    }
  }
  for (const statement of top) {
    if (statement.kind() !== "expression_statement") continue;
    const a = named(statement)[0];
    if (a?.kind() === "assignment_expression" && a.field("left")?.text() === "module.exports") {
      const right = unwrap(a.field("right"));
      return { object: right?.kind() === "object" ? right : null, standalone: top.length === 1 && right?.kind() === "object" };
    }
  }
  return { object: null, standalone: false };
}

export function readConfig(file: string): JestConfig {
  const name = file.split("/").at(-1) ?? file;
  const empty = { objectNode: null, options: null, standalone: false, comments: [], hasErrors: false };
  if (name === "package.json" || name.endsWith(".json")) {
    const format = name === "package.json" ? "package.json" : "json";
    try {
      const json = JSON.parse(readText(file) ?? "null");
      const values = format === "package.json" ? json?.jest : json;
      if (!values || typeof values !== "object" || Array.isArray(values)) return { file, format, ...empty, values: null, unreadable: format === "package.json" ? 'no "jest" object' : "not a JSON object" };
      return { file, format, ...empty, standalone: true, values, unreadable: null };
    } catch {
      return { file, format, ...empty, values: null, unreadable: "invalid JSON" };
    }
  }
  const format = /\.[cm]?ts$/.test(name) ? "ts" : "js";
  const root = rootOf(file);
  const nodes = walk(root);
  const comments = nodes.filter((n) => n.kind() === "comment").map((n) => n.text());
  const hasErrors = nodes.some((n) => n.kind() === "ERROR");
  const { object, standalone } = exportedConfig(root);
  if (!object) return { file, format, objectNode: null, options: null, values: null, standalone: false, comments, hasErrors, unreadable: "no exported config object" };
  const options = objectEntries(object)?.map((e) => ({ ...e, staticValue: tryStatic(e.value) })) ?? null;
  const values = tryStatic(object);
  return {
    file,
    format,
    objectNode: object,
    options,
    values: values && typeof values === "object" && !Array.isArray(values) ? values : null,
    standalone,
    comments,
    hasErrors,
    unreadable: options ? (values === undefined ? "options that aren't literals" : null) : "spreads, computed keys or shorthands",
  };
}
