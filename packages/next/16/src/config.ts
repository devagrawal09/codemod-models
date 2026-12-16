import type { Edit, SgNode } from "codemod/ast-grep";
import { code, remove, replace } from "codemod/ast-edit";
import { appOf, type NextOptions } from "./project.ts";
import { literalValue } from "./read.ts";
import { fileOf, findExports, isFunction, localDeclaration, parseFile, stringValue, where } from "./syntax.ts";

export interface NextConfig {
  /** The config object literal. */
  node: SgNode;
  file: string;
  /**
   * `"object"`: `export default { ... }`. `"function"`: `(phase) => ({ ... })`,
   * so the object is what the function returns.
   */
  shape: "object" | "function";
  /** Wrappers around the config, outermost first: `["withSentryConfig", "withMDX"]`. */
  wrappers: string[];
}

export interface ConfigOption {
  /** The value. */
  node: SgNode;
  /** The `key: value` pair. */
  pairNode: SgNode;
  /** Dotted path: `images.remotePatterns`. */
  key: string;
  /** The value when it is a literal; undefined otherwise. */
  value: unknown;
}

/** The value `node` stands for: looks through identifiers bound at the top level, wrappers, `as`/`satisfies`. */
function resolveConfig(node: SgNode | null, root: SgNode, wrappers: string[], depth = 0): { node: SgNode; shape: NextConfig["shape"] } | null {
  let current = node;
  for (let guard = depth; current && guard < 20; guard++) {
    switch (current.kind()) {
      case "object":
        return { node: current, shape: "object" };
      case "identifier": {
        const decl = localDeclaration(root, current.text());
        current = decl?.valueNode ?? null;
        break;
      }
      case "as_expression":
      case "satisfies_expression":
        current = current.child(0);
        break;
      case "parenthesized_expression":
        current = current.child(1);
        break;
      case "ternary_expression": {
        const branches = [current.field("consequence"), current.field("alternative")].map((branch) => {
          const own: string[] = [];
          return { found: resolveConfig(branch, root, own, guard + 1), wrappers: own };
        });
        const [a, b] = branches;
        if (!a!.found || !b!.found || a!.found.node.range().start.index !== b!.found.node.range().start.index) return null;
        for (const name of [...a!.wrappers, ...b!.wrappers]) if (!wrappers.includes(name)) wrappers.push(name);
        return a!.found;
      }
      case "call_expression": {
        wrappers.push(current.field("function")!.text());
        current = current.field("arguments")?.children().find((c) => c.isNamed()) ?? null;
        break;
      }
      case "arrow_function":
      case "function_expression":
      case "function_declaration": {
        const body = current.field("body");
        const found = resolveConfig(returnedValue(body), root, wrappers, guard + 1);
        return found && { node: found.node, shape: "function" };
      }
      default:
        return null;
    }
  }
  return null;
}

/** Only a single unconditional return can stand in for an unevaluated config function. */
function returnedValue(body: SgNode | null): SgNode | null {
  if (body?.kind() !== "statement_block") return body;
  const returns = body.findAll({ rule: { kind: "return_statement" } }).filter(node =>
    !node.ancestors().slice(0, node.ancestors().findIndex(a => a.id() === body.id()))
      .some(a => isFunction(a) || a.kind() === "method_definition"));
  if (returns.length !== 1 || returns[0]!.parent()?.id() !== body.id()) return null;
  return returns[0]!.children().find(node => node.isNamed() && node.kind() !== "comment") ?? null;
}

/** The config of `node`'s Next.js app, or null when it has no next.config. */
export function configOf(node: SgNode | string, options: NextOptions = {}): NextConfig | null {
  const app = appOf(typeof node === "string" ? node : fileOf(node), options);
  if (!app.configFile) return null;
  const found = readConfig(parseFile(app.configFile).root(), app.configFile);
  if (!found) {
    throw new Error(`${app.configFile}: can't find the config object it exports (expected an object, a wrapper around one, or a function returning one unconditionally)`);
  }
  return found;
}

/** The statically visible object in this config, before any plugins run. */
export function readConfig(root: SgNode, file: string): NextConfig | null {
  let exported = findExports(root).find(entry => entry.name === "default")?.valueNode ?? null;
  for (const child of root.children()) {
    const assignment = child.kind() === "expression_statement" ? child.child(0) : null;
    if (assignment?.kind() === "assignment_expression" && assignment.field("left")?.text() === "module.exports") {
      exported = assignment.field("right");
    }
  }
  const wrappers: string[] = [];
  const found = resolveConfig(exported, root, wrappers);
  return found ? { node: found.node, file, shape: found.shape, wrappers } : null;
}

function pairs(object: SgNode): SgNode[] {
  return object.children().filter((c) => c.kind() === "pair" || c.kind() === "method_definition" || c.kind() === "shorthand_property_identifier");
}

/** Flatten statically visible object spreads in evaluation order. Imported or mutable values stay opaque. */
export function configMembers(object: SgNode): SgNode[] {
  const root = object.getRoot().root();
  const flatten = (object: SgNode, seen: ReadonlySet<number>): SgNode[] =>
    object.children().flatMap(member => {
      if (member.kind() !== "spread_element") {
        return ["pair", "method_definition", "shorthand_property_identifier"].includes(String(member.kind())) ? [member] : [];
      }
      let value = member.children().find(child => child.isNamed() && child.kind() !== "comment");
      if (value?.kind() === "identifier") {
        const decl = localDeclaration(root, value.text());
        const statement = decl?.nameNode.parent()?.parent();
        const name = value.text();
        const onlySpread = root.findAll({ rule: { kind: "identifier" } })
          .filter(id => id.text() === name).every(id =>
            id.id() === decl?.nameNode.id() || id.parent()?.kind() === "spread_element");
        value = onlySpread && statement?.kind() === "lexical_declaration" && statement.child(0)?.kind() === "const"
          ? decl?.valueNode : undefined;
      }
      while (value && ["parenthesized_expression", "as_expression", "satisfies_expression"].includes(String(value.kind()))) {
        value = value.children().find(child => child.isNamed() && child.kind() !== "comment");
      }
      const id = value?.range().start.index;
      return id !== undefined && !seen.has(id) && value?.kind() === "object"
        ? flatten(value, new Set(seen).add(id))
        : [member];
    });
  return flatten(object, new Set([object.range().start.index]));
}

function keyOf(pair: SgNode): string {
  const key = pair.kind() === "shorthand_property_identifier" ? pair : pair.field("key") ?? pair.field("name");
  return key ? stringValue(key) ?? key.text() : "";
}

/** Every option of the config, nested objects flattened to dotted keys (both the object and its keys are listed). */
export function findConfigOptions(config: NextConfig): ConfigOption[] {
  const out: ConfigOption[] = [];
  const walk = (object: SgNode, prefix: string) => {
    const effective = new Map(configMembers(object)
      .filter(member => member.kind() !== "spread_element")
      .map(pair => [keyOf(pair), pair]));
    for (const pair of effective.values()) {
      const key = prefix + keyOf(pair);
      const value = pair.kind() === "pair" ? pair.field("value")! : pair;
      out.push({ node: value, pairNode: pair, key, value: literalValue(value) });
      if (value.kind() === "object") walk(value, key + ".");
    }
  };
  walk(config.node, "");
  return out;
}

/** One option by dotted key, or null. */
export function configOptionOf(config: NextConfig, key: string): ConfigOption | null {
  return findConfigOptions(config).find((o) => o.key === key) ?? null;
}

/** What the config's `redirects()`, `rewrites()` or `headers()` returns, when it is a literal array (or rewrites' `{ beforeFiles, afterFiles, fallback }`). */
export function configRoutesOf(config: NextConfig, kind: "redirects" | "rewrites" | "headers"): unknown {
  const option = configOptionOf(config, kind);
  if (!option) return null;
  const fn = option.node;
  return literalValue(returnedValue(fn.field("body"))) ?? null;
}

/**
 * Set a config option to `value` (code text: `"true"`, `'"standalone"'`,
 * `"{ remotePatterns: [] }"`), creating the objects on its dotted path.
 */
export function setConfigOption(config: NextConfig, key: string, value: string): Edit[] {
  const existing = configOptionOf(config, key);
  if (existing) return [replace(existing.node, code(value))];
  const parts = key.split(".");
  for (let i = parts.length - 1; i > 0; i--) {
    const parent = configOptionOf(config, parts.slice(0, i).join("."));
    if (!parent) continue;
    if (parent.node.kind() !== "object") {
      throw new Error(`${where(parent.node)}: ${parts.slice(0, i).join(".")} isn't an object literal, so ${key} can't be set inside it`);
    }
    return [addPair(parent.node, parts.slice(i), value)];
  }
  return [addPair(config.node, parts, value)];
}

function propertyKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
}

function lastLeaf(node: SgNode): SgNode {
  let current = node;
  for (let kids = current.children(); kids.length; kids = current.children()) current = kids.at(-1)!;
  return current;
}

function addPair(object: SgNode, path: string[], value: string): Edit {
  let text = value;
  for (let i = path.length - 1; i > 0; i--) text = `{ ${propertyKey(path[i])}: ${text} }`;
  const pair = `${propertyKey(path[0])}: ${text}`;
  const last = pairs(object).at(-1);
  if (!last) return replace(object, `{ ${pair} }`);
  const leaf = lastLeaf(last);
  const multiline = object.range().start.line !== last.range().start.line;
  const indent = multiline ? " ".repeat(last.range().start.column) : "";
  return leaf.replace(`${leaf.text()},${multiline ? "\n" + indent : " "}${pair}`);
}

/** Remove an option; nothing when it isn't set. */
export function removeConfigOption(config: NextConfig, key: string): Edit[] {
  const option = configOptionOf(config, key);
  return option ? [remove(option.pairNode)] : [];
}

/**
 * Move an option to another key, keeping its value (`experimental.turbo` to
 * `turbopack`). Throws when `to` is already set.
 */
export function renameConfigOption(config: NextConfig, from: string, to: string): Edit[] {
  const option = configOptionOf(config, from);
  if (!option) return [];
  if (configOptionOf(config, to)) {
    throw new Error(`${where(option.node)}: can't move ${from} to ${to}, ${to} is already set`);
  }
  const fromParts = from.split(".");
  const toParts = to.split(".");
  if (fromParts.slice(0, -1).join(".") === toParts.slice(0, -1).join(".")) {
    const key = option.pairNode.kind() === "pair" ? option.pairNode.field("key")! : option.pairNode;
    return [replace(key, propertyKey(toParts.at(-1)!))];
  }
  return [...removeConfigOption(config, from), ...setConfigOption(config, to, option.node.text())];
}
