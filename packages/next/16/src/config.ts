import type { Edit, SgNode } from "codemod/ast-grep";
import { code, remove, replace } from "codemod/ast-edit";
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";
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

/** `a/./b/../c` as `a/c`; null when it climbs above the target. */
function normalizePath(path: string): string | null {
  const out: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (!out.length) return null;
      out.pop();
    } else out.push(part);
  }
  return out.join("/");
}

/** Every target a package.json `imports` or `exports` map gives `request`, under any condition; null when none matches. */
function mappedTargets(map: unknown, request: string): string[] | null {
  if (!map || typeof map !== "object" || Array.isArray(map)) return null;
  const leaves = (value: unknown): string[] =>
    typeof value === "string" ? [value]
    : Array.isArray(value) ? value.flatMap(leaves)
    : value && typeof value === "object" ? Object.values(value).flatMap(leaves)
    : [];
  const entries = Object.entries(map as Record<string, unknown>);
  const exact = entries.find(([key]) => key === request);
  if (exact) return leaves(exact[1]);
  const pattern = entries
    .filter(([key]) => key.split("*").length === 2 && request.startsWith(key.split("*")[0]!) && request.endsWith(key.split("*")[1]!) &&
      request.length >= key.length - 1)
    .sort(([a], [b]) => b.length - a.length)[0];
  if (!pattern) return null;
  const [prefix, suffix] = pattern[0].split("*") as [string, string];
  const star = request.slice(prefix.length, request.length - suffix.length);
  return leaves(pattern[1]).map(target => target.split("*").join(star));
}

/** The files a bare specifier loads from a package of this repository, under any export condition; null otherwise. */
function packageTargets(specifier: string): string[] | null {
  const match = /^((?:@[^/]+\/)?[^/@][^/]*)(?:\/(.+))?$/.exec(specifier);
  if (!match) return null;
  const pkg = dependencies().package(match[1]!);
  if (!pkg || pkg.name !== match[1]) return null;
  const manifest = JSON.parse(files.read(pkg.manifest)) as { exports?: unknown };
  const request = match[2] ? `./${match[2]}` : ".";
  const exports = manifest.exports;
  const map = exports === undefined ? null
    : typeof exports === "string" || Array.isArray(exports) || (exports && typeof exports === "object" && !Object.keys(exports).some(key => key.startsWith(".")))
      ? { ".": exports } : exports;
  const targets = map ? mappedTargets(map, request) : request === "." ? null : [request];
  return targets && filesIn(pkg.dir, targets);
}

function filesIn(dir: string, targets: string[]): string[] | null {
  const out: string[] = [];
  for (const target of targets) {
    if (!target.startsWith("./")) return null;
    const file = normalizePath(`${dir}/${target}`);
    if (!file || (dir !== "." && !file.startsWith(`${dir}/`)) || !files.exists(file)) return null;
    out.push(file);
  }
  return out.length ? out : null;
}

/**
 * Every file `specifier` can load from `file`: a relative path, a `#` import of its package (every
 * condition's target, since the one Node picks depends on --conditions), or a package of this
 * repository. null when one of them can't be found statically.
 */
function moduleTargets(file: string, specifier: string): string[] | null {
  const dir = file.split("/").slice(0, -1).join("/") || ".";
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    const target = normalizePath(`${dir}/${specifier}`);
    return target && files.exists(target) ? [target] : null;
  }
  if (!specifier.startsWith("#")) return packageTargets(specifier);
  const pkg = dependencies().packageOf(file, { all: true });
  if (!pkg) return null;
  const targets = mappedTargets((JSON.parse(files.read(pkg.manifest)) as { imports?: unknown }).imports, specifier);
  if (!targets?.length) return null;
  const out: string[] = [];
  for (const target of targets) {
    const found = target.startsWith("./") ? filesIn(pkg.dir, [target]) : packageTargets(target);
    if (!found) return null;
    out.push(...found);
  }
  return out;
}

const readingKeys = new Set<string>();

/**
 * The options an imported config object can set, when `name` is a default import whose module (under
 * every condition) exports an object literal with static keys and nothing else touches it; else null.
 * Its values stay unread: only which keys it may set is known.
 */
function importedObjectKeys(root: SgNode, file: string, name: string): Set<string> | null {
  const statement = root.children().find(child => child.kind() === "import_statement" && !/^import\s+type\b/.test(child.text()) &&
    child.children().find(c => c.kind() === "import_clause")?.children().some(c => c.kind() === "identifier" && c.text() === name));
  const specifier = statement && stringValue(statement.field("source"));
  const used = root.findAll({ rule: { kind: "identifier" } }).filter(id => id.text() === name);
  if (!specifier || !used.every(id => id.parent()?.kind() === "spread_element" || id.parent()?.kind() === "import_clause")) return null;
  const targets = moduleTargets(file, specifier);
  if (!targets) return null;
  const keys = new Set<string>();
  for (const target of targets) {
    if (!/\.[cm]?[jt]sx?$/.test(target) || readingKeys.has(target)) return null;
    readingKeys.add(target);
    try {
      const targetRoot = parseFile(target).root();
      const exported = findExports(targetRoot).find(entry => entry.name === "default");
      let value: SgNode | null = exported?.valueNode ?? null;
      while (value && ["parenthesized_expression", "as_expression", "satisfies_expression"].includes(String(value.kind()))) {
        value = value.children().find(child => child.isNamed() && child.kind() !== "comment") ?? null;
      }
      if (value?.kind() !== "object") return null;
      // A named object is only static when the export is its one use.
      if (exported?.nameNode && exported.nameNode.id() !== value.id()) {
        const local = exported.nameNode.text();
        const statement = exported.nameNode.parent()?.parent();
        const uses = targetRoot.findAll({ rule: { kind: "identifier" } }).filter(id => id.text() === local);
        if (statement?.kind() !== "lexical_declaration" || statement.child(0)?.kind() !== "const" || uses.length > 2) return null;
      }
      for (const member of configMembers(value)) {
        const key = member.kind() === "shorthand_property_identifier" ? member : member.field("key") ?? member.field("name");
        if (member.kind() === "spread_element" || !key || key.kind() === "computed_property_name") return null;
        keys.add(keyOf(member));
      }
    } finally {
      readingKeys.delete(target);
    }
  }
  return keys;
}

/** files.exists, false where the files API refuses the path (a symlinked package, as pnpm and npm's file: links install). */
function readable(path: string): boolean {
  try {
    return files.exists(path);
  } catch {
    return false;
  }
}

/** Whether a module, or a module it imports relatively (within `within`), mentions `word`; at most `limit` files. */
function mentionsInModules(entries: string[], word: RegExp, within: string, limit = 400): boolean {
  const seen = new Set<string>();
  const queue = [...entries];
  while (queue.length && seen.size < limit) {
    const file = queue.shift()!;
    if (seen.has(file) || !readable(file)) continue;
    seen.add(file);
    const text = files.read(file);
    if (word.test(text)) return true;
    for (const [, spec] of text.matchAll(/(?:from\s*|import\s*\(\s*|require\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/g)) {
      const base = normalizePath(`${file.split("/").slice(0, -1).join("/")}/${spec}`);
      if (!base || (within !== "." && !base.startsWith(`${within}/`))) continue;
      for (const candidate of [base, `${base}.js`, `${base}.mjs`, `${base}.cjs`, `${base}.ts`, `${base}/index.js`]) {
        if (readable(candidate)) { queue.push(candidate); break; }
      }
    }
  }
  return false;
}

/**
 * An installed package's directory, looked up from `fromDir` toward the target root as Node.js does; null if absent or
 * not readable here (a symlink, which the files API doesn't follow).
 */
function installedPackageDir(fromDir: string, name: string): string | null {
  for (let dir = fromDir; ; dir = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : ".") {
    const candidate = dir === "." || dir === "" ? `node_modules/${name}` : `${dir}/node_modules/${name}`;
    if (readable(`${candidate}/package.json`)) return candidate;
    if (dir === "." || dir === "") return null;
  }
}

/**
 * The module `node` loads with CommonJS: "x" for `require("x")`, `require("x").default`, and a call of either
 * (`require("x")(options)`); null for anything else.
 */
function requiredSpecifier(node: SgNode | null): string | null {
  let current = node;
  for (let guard = 0; current && guard < 6; guard++) {
    if (current.kind() === "parenthesized_expression") current = current.children().find((c) => c.isNamed()) ?? null;
    else if (current.kind() === "member_expression" && current.field("property")?.text() === "default") current = current.field("object");
    else if (current.kind() === "call_expression") {
      const callee = current.field("function");
      if (callee?.kind() === "identifier" && callee.text() === "require") {
        const argument = current.field("arguments")?.children().find((c) => c.isNamed());
        return (argument && stringValue(argument)) || null;
      }
      current = callee;
    } else return null;
  }
  return null;
}

export type WrapperExtensions =
  | { sets: true; why: string }
  | { sets: false; uninstalled?: string };

/**
 * Whether a plugin the config is wrapped in (`withMDX(config)`, `withNextIntl(config)`) can set pageExtensions: its
 * code mentions the option. The wrapper is followed to its import (through a local `const withX = createX()`): a
 * local module is read, an installed package's modules from its entry. A package that isn't installed can't be read:
 * `uninstalled` names it, and the default is assumed. A wrapper that can't be followed counts as setting it.
 */
export function wrapperPageExtensions(root: SgNode, file: string, wrapper: string): WrapperExtensions {
  const word = /\bpageExtensions\b/;
  // A plugin written inline: require("x")(options)(config).
  const inline = /^require\s*\(\s*(["'`])([^"'`]+)\1\s*\)/.exec(wrapper)?.[2] ?? null;
  let name = inline ? "" : /^[A-Za-z_$][\w$]*/.exec(wrapper)?.[0] ?? "";
  for (let hops = 0; (name || inline) && hops < 4; hops++) {
    let specifier: string | null = inline;
    if (!specifier) {
      const decl = localDeclaration(root, name);
      if (decl) {
        const value = decl.valueNode;
        // `const withX = require("x")(options)`, `require("x").default`, `require("x")`: as an import of "x".
        specifier = requiredSpecifier(value);
        if (!specifier && value.kind() === "call_expression") {
          name = /^[A-Za-z_$][\w$]*/.exec(value.field("function")?.text() ?? "")?.[0] ?? "";
          continue;
        }
        if (!specifier) return word.test(value.text()) ? { sets: true, why: `${wrapper} may set pageExtensions` } : { sets: false };
      } else {
        const statement = root.children().find((child) => child.kind() === "import_statement" &&
          child.children().find((c) => c.kind() === "import_clause")?.findAll({ rule: { kind: "identifier" } }).some((id) => id.text() === name));
        specifier = (statement && stringValue(statement.field("source"))) || null;
      }
    }
    if (!specifier) break;
    if (specifier.startsWith(".") || specifier.startsWith("#")) {
      const targets = moduleTargets(file, specifier);
      if (!targets) break;
      return mentionsInModules(targets, word, ".") ? { sets: true, why: `${wrapper} (from ${specifier}) may set pageExtensions` } : { sets: false };
    }
    const match = /^((?:@[^/]+\/)?[^/@][^/]*)(?:\/(.+))?$/.exec(specifier);
    if (!match) break;
    const dir = installedPackageDir(file.split("/").slice(0, -1).join("/") || ".", match[1]!);
    if (!dir) return { sets: false, uninstalled: match[1]! };
    const manifest = JSON.parse(files.read(`${dir}/package.json`)) as { exports?: unknown; main?: string; module?: string };
    const request = match[2] ? `./${match[2]}` : ".";
    const exportsMap = manifest.exports === undefined ? null
      : typeof manifest.exports === "string" || Array.isArray(manifest.exports) || (manifest.exports && typeof manifest.exports === "object" && !Object.keys(manifest.exports).some((key) => key.startsWith(".")))
        ? { ".": manifest.exports } : manifest.exports;
    const targets = (exportsMap ? mappedTargets(exportsMap, request) : [request === "." ? `./${manifest.main ?? "index.js"}` : request]) ?? [];
    const entries = targets.flatMap((target) => {
      const path = normalizePath(`${dir}/${target}`);
      return path ? [path, `${path}.js`, `${path}/index.js`].filter((p) => readable(p)).slice(0, 1) : [];
    });
    if (!entries.length) break;
    return mentionsInModules(entries, word, dir) ? { sets: true, why: `${wrapper} (from ${match[1]}) may set pageExtensions` } : { sets: false };
  }
  return { sets: true, why: `${wrapper} may set pageExtensions (its code couldn't be read)` };
}

/** For a spread in a config object: the options it may set when they are known statically (see importedObjectKeys); else null. */
export function spreadKeys(spread: SgNode): Set<string> | null {
  const value = spread.children().find(child => child.isNamed() && child.kind() !== "comment");
  if (value?.kind() !== "identifier") return null;
  const root = spread.getRoot().root();
  if (localDeclaration(root, value.text())) return null;
  return importedObjectKeys(root, fileOf(spread), value.text());
}

/**
 * Flatten statically visible object spreads in evaluation order. A spread of an imported object that is
 * empty under every condition sets nothing and is left out; other imported or mutable values stay opaque.
 */
export function configMembers(object: SgNode): SgNode[] {
  const root = object.getRoot().root();
  const flatten = (object: SgNode, seen: ReadonlySet<number>): SgNode[] =>
    object.children().flatMap(member => {
      if (member.kind() !== "spread_element") {
        return ["pair", "method_definition", "shorthand_property_identifier"].includes(String(member.kind())) ? [member] : [];
      }
      if (spreadKeys(member)?.size === 0) return [];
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
