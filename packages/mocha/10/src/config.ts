// .mocharc.* and package.json "mocha": the options, read statically.

import type { SgNode } from "codemod/ast-grep";
import { named, objectEntries, readText, rootOf, tryStatic, unwrap, type Static } from "./ast.ts";

/** Mocha 10's config files, in the order it picks the first one present. */
export const CONFIG_NAMES = [".mocharc.js", ".mocharc.cjs", ".mocharc.yaml", ".mocharc.yml", ".mocharc.jsonc", ".mocharc.json"];

/** Mocha's default `spec`. */
export const DEFAULT_SPEC = ["./test/*.{js,cjs,mjs}"];

/** One option of a JS config. */
export interface ConfigOption {
  key: string;
  keyNode: SgNode;
  value: SgNode;
  pair: SgNode;
  staticValue: Static | undefined;
}

export interface MochaConfig {
  /** The config file (.mocharc.* or package.json), relative to the target. */
  file: string;
  format: "js" | "yaml" | "json" | "package.json";
  /** The exported object of a JS config. */
  objectNode: SgNode | null;
  /** A JS config's options; null when it has spreads, computed keys or shorthands, and for other formats. */
  options: ConfigOption[] | null;
  /** Every option's value when the whole config is literal; null otherwise. */
  values: { [key: string]: Static } | null;
  /** Why the model couldn't read the config, when it couldn't. */
  unreadable: string | null;
}

/** The .mocharc.* files in `dir`, in Mocha's order (it loads the first). */
export function configFilesIn(dir: string): string[] {
  const base = dir === "." || dir === "" ? "" : `${dir}/`;
  return CONFIG_NAMES.map((n) => base + n).filter((p) => readText(p) !== undefined);
}

/** Whether `dir`'s package.json has a "mocha" key. */
export function packageJsonConfigIn(dir: string): boolean {
  const raw = readText(`${dir === "." || dir === "" ? "" : `${dir}/`}package.json`);
  if (!raw) return false;
  try {
    const json = JSON.parse(raw);
    return !!json && typeof json === "object" && Object.hasOwn(json, "mocha");
  } catch {
    return false;
  }
}

/** JSON with comments and trailing commas, as plain JSON text. */
export function stripJsonc(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? text.length : end + 1;
    } else out += c;
  }
  return out.replace(/,(\s*[}\]])/g, "$1");
}

function yamlScalar(raw: string): Static {
  const v = raw.trim();
  if (/^(['"]).*\1$/.test(v)) return v.startsWith('"') ? (JSON.parse(v) as string) : v.slice(1, -1).replace(/''/g, "'");
  if (v === "true" || v === "false") return v === "true";
  if (v === "null" || v === "~" || v === "") return null;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (/^\[.*\]$/.test(v)) return v.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean).map(yamlScalar);
  if (/[{}&*!|>]/.test(v[0])) throw new Error(`YAML the model doesn't read: ${v}`);
  return v;
}

/** A flat YAML map: `key: scalar`, `key: [a, b]`, and `key:` followed by `- item` lines. Throws on anything else. */
export function readYaml(text: string): { [key: string]: Static } {
  const out: { [key: string]: Static } = {};
  let list: Static[] | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "").replace(/^#.*$/, "");
    if (!line.trim() || line.trim() === "---") continue;
    const item = /^\s+-\s+(.*)$/.exec(line) ?? /^-\s+(.*)$/.exec(line);
    if (item && list) {
      list.push(yamlScalar(item[1]));
      continue;
    }
    const pair = /^([A-Za-z0-9_-]+|'[^']*'|"[^"]*")\s*:(?:\s+(.*))?$/.exec(line);
    if (!pair) throw new Error(`YAML the model doesn't read: ${line.trim()}`);
    const key = pair[1].replace(/^['"]|['"]$/g, "");
    if (pair[2] === undefined || pair[2].trim() === "") {
      list = [];
      out[key] = list;
    } else {
      list = null;
      out[key] = yamlScalar(pair[2]);
    }
  }
  return out;
}

/** A JS config's exported object: `module.exports = {...}` or `export default {...}`. */
function exportedObject(file: SgNode): SgNode | null {
  for (const statement of named(file)) {
    if (statement.kind() === "export_statement" && statement.children().some((c) => c.kind() === "default")) {
      const value = unwrap(statement.field("value"));
      return value?.kind() === "object" ? value : null;
    }
    if (statement.kind() !== "expression_statement") continue;
    const a = named(statement)[0];
    if (a?.kind() === "assignment_expression" && a.field("left")?.text() === "module.exports") {
      const right = unwrap(a.field("right"));
      return right?.kind() === "object" ? right : null;
    }
  }
  return null;
}

export function readConfig(file: string): MochaConfig {
  const name = file.split("/").at(-1) ?? file;
  const empty = { objectNode: null, options: null };
  const text = readText(file);
  if (text === undefined) return { file, format: "json", ...empty, values: null, unreadable: "no such file" };
  const asObject = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as { [key: string]: Static }) : null);
  if (name === "package.json") {
    try {
      const values = asObject(JSON.parse(text)?.mocha);
      return { file, format: "package.json", ...empty, values, unreadable: values ? null : 'no "mocha" object' };
    } catch {
      return { file, format: "package.json", ...empty, values: null, unreadable: "invalid JSON" };
    }
  }
  if (/\.jsonc?$/.test(name)) {
    try {
      const values = asObject(JSON.parse(stripJsonc(text)));
      return { file, format: "json", ...empty, values, unreadable: values ? null : "not a JSON object" };
    } catch {
      return { file, format: "json", ...empty, values: null, unreadable: "invalid JSON" };
    }
  }
  if (/\.ya?ml$/.test(name)) {
    try {
      return { file, format: "yaml", ...empty, values: readYaml(text), unreadable: null };
    } catch (e) {
      return { file, format: "yaml", ...empty, values: null, unreadable: e instanceof Error ? e.message : String(e) };
    }
  }
  const object = exportedObject(rootOf(file));
  if (!object) return { file, format: "js", ...empty, values: null, unreadable: "no exported config object" };
  const options = objectEntries(object)?.map((e) => ({ ...e, staticValue: tryStatic(e.value) })) ?? null;
  const values = asObject(tryStatic(object));
  return { file, format: "js", objectNode: object, options, values, unreadable: options ? (values ? null : "options that aren't literals") : "spreads, computed keys or shorthands" };
}
