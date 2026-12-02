// JavaScript helpers the model reads with: where a node is, string values,
// and what an identifier or import refers to, across files and .vue blocks.
// symbols() can't read a block parsed from a .vue file, so references are
// resolved here by reading declarations and import statements.

import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";

import { blockOf, isSfcRoot, lineOf as lineAt, scriptRoots } from "./sfc.ts";

// ---------------------------------------------------------------- where

/** The file a node is in: its own file, or the .vue file of the block it was parsed from. */
export function fileOf(node: SgNode): string {
  return blockOf(node)?.file ?? node.getRoot().relativeFilename();
}

/** The 1-based line of `node` in its file (a .vue block's lines count from the block's place). */
export function lineOf(node: SgNode): number {
  const block = blockOf(node);
  const line = node.range().start.line;
  return block ? lineAt(block.fileText, block.start) + line : line + 1;
}

/** The JS roots to search under `node`: a .vue file's scripts, or the node itself. */
export function programsOf(node: SgNode): SgNode[] {
  return node.is("document") || node.is("fragment") ? scriptRoots(node) : [node];
}

/** Where `node` starts in its file (a .vue block's nodes counted from the block's place), for ordering. */
export function offsetOf(node: SgNode): number {
  return (blockOf(node)?.start ?? 0) + node.range().start.index;
}

export function where(node: SgNode): string {
  return `${fileOf(node)}:${lineOf(node)}`;
}

// ---------------------------------------------------------------- syntax

export function named(node: SgNode | null | undefined): SgNode[] {
  return node ? node.children().filter((c) => c.isNamed() && !c.is("comment")) : [];
}

export function argsOf(call: SgNode): SgNode[] {
  return named(call.field("arguments"));
}

/** Strips parentheses, `as`, `satisfies` and `!` around an expression. */
export function unwrap(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current) {
    if (current.is("parenthesized_expression")) current = named(current)[0] ?? null;
    else if (current.is("as_expression") || current.is("satisfies_expression") || current.is("non_null_expression")) current = named(current)[0] ?? null;
    else return current;
  }
  return null;
}

export const FUNCTION_KINDS = ["function_expression", "function", "arrow_function", "function_declaration", "method_definition", "generator_function", "generator_function_declaration"];

export function isFunction(node: SgNode | null | undefined): boolean {
  return !!node && FUNCTION_KINDS.some((k) => node.is(k));
}

/** A function's parameters, in order (an arrow's lone parameter too). */
export function paramsOf(fn: SgNode): SgNode[] {
  const single = fn.field("parameter");
  if (single) return [single];
  return named(fn.field("parameters")).map((p) => (p.is("required_parameter") || p.is("optional_parameter") ? (p.field("pattern") ?? p) : p));
}

/** The text of a string literal or a template literal without substitutions, else null. */
export function literalString(node: SgNode | null | undefined): string | null {
  const n = unwrap(node);
  if (!n) return null;
  if (n.is("string")) return n.children().filter((c) => c.is("string_fragment") || c.is("escape_sequence")).map((c) => unescape(c)).join("");
  if (n.is("template_string")) {
    if (n.children().some((c) => c.is("template_substitution"))) return null;
    return n.text().slice(1, -1);
  }
  return null;
}

function unescape(node: SgNode): string {
  if (!node.is("escape_sequence")) return node.text();
  const t = node.text();
  const simple: Record<string, string> = { n: "\n", t: "\t", r: "\r", "'": "'", '"': '"', "\\": "\\" };
  return simple[t[1]] ?? t.slice(1);
}

/** A property key's name: `a`, `"a"`, `1`; null for a computed key. */
export function keyName(key: SgNode | null | undefined): string | null {
  if (!key) return null;
  if (key.is("property_identifier") || key.is("identifier") || key.is("shorthand_property_identifier") || key.is("private_property_identifier")) return key.text();
  if (key.is("number")) return key.text();
  return literalString(key);
}

/** An object literal's own properties, with spreads followed (`...base`) through `resolve`. */
export function propertiesOf(object: SgNode, seen = new Set<string>()): SgNode[] {
  const out: SgNode[] = [];
  for (const child of named(object)) {
    if (child.is("spread_element")) {
      const target = resolveValue(named(child)[0]);
      const k = target ? keyOf(target) : "";
      if (target?.is("object") && !seen.has(k)) {
        seen.add(k);
        out.push(...propertiesOf(target, seen));
      }
      continue;
    }
    out.push(child);
  }
  return out;
}

/** The key node of a property (`pair`, `method_definition`, shorthand). */
export function propertyKey(prop: SgNode): SgNode | null {
  if (prop.is("pair")) return prop.field("key");
  if (prop.is("method_definition")) return prop.field("name");
  if (prop.is("shorthand_property_identifier")) return prop;
  return null;
}

/** The value of property `name` of an object literal (spreads followed), or null. */
export function propertyValue(object: SgNode | null | undefined, name: string): SgNode | null {
  if (!object?.is("object")) return null;
  let found: SgNode | null = null;
  for (const prop of propertiesOf(object)) {
    const key = propertyKey(prop);
    if (keyName(key) !== name) continue;
    if (prop.is("pair")) found = prop.field("value");
    else if (prop.is("method_definition")) found = prop;
    else if (prop.is("shorthand_property_identifier")) found = prop;
  }
  return found;
}

/** The property node itself (pair, method, shorthand) named `name`. */
export function propertyNode(object: SgNode | null | undefined, name: string): SgNode | null {
  if (!object?.is("object")) return null;
  let found: SgNode | null = null;
  for (const prop of named(object)) if (keyName(propertyKey(prop)) === name) found = prop;
  return found;
}

export function keyOf(node: SgNode): string {
  const r = node.range();
  return `${fileOf(node)}:${blockOf(node)?.start ?? 0}:${r.start.index}:${r.end.index}:${node.kind()}`;
}

/** The node of `root`'s tree with the same range and kind as `node` (from another parse of the same text). */
export function sameNodeIn(root: SgNode, node: SgNode): SgNode | null {
  const want = node.range();
  let current: SgNode | null = root;
  while (current) {
    const r = current.range();
    if (r.start.index === want.start.index && r.end.index === want.end.index && current.kind() === node.kind()) return current;
    let next: SgNode | null = null;
    for (const child of current.children()) {
      const c = child.range();
      if (c.start.index <= want.start.index && want.end.index <= c.end.index) {
        next = child;
        break;
      }
    }
    current = next;
  }
  return null;
}

// ---------------------------------------------------------------- files

const rootCache = new Map<string, { text: string; roots: SgNode[] }>();

export function languageOf(path: string): string {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

/** The script roots of the file at `path` (parsed once per text), or [] when it is missing. */
export function rootsOfFile(path: string): SgNode[] {
  if (!files.exists(path)) return [];
  const text = files.read(path);
  const cached = rootCache.get(path);
  if (cached && cached.text === text) return cached.roots;
  const root = parse({ text, path, language: languageOf(path) }).root();
  const roots = isSfcRoot(root) ? scriptRoots(root) : [root];
  if (rootCache.size > 500) rootCache.clear();
  rootCache.set(path, { text, roots });
  return roots;
}

/** Remember the caller's own root for its file, so records point at nodes it can edit. */
export function rememberRoot(node: SgNode): void {
  const top = node.getRoot().root();
  if (blockOf(node)) return;
  const path = top.getRoot().relativeFilename();
  if (!path) return;
  const text = top.getRoot().source();
  const roots = isSfcRoot(top) ? scriptRoots(top) : [top];
  rootCache.set(path, { text, roots });
}

const EXTENSIONS = ["", ".js", ".ts", ".mjs", ".jsx", ".tsx", ".vue", "/index.js", "/index.ts", "/index.mjs", "/index.vue"];

function normalize(path: string): string {
  const out: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

function dirname(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

function packageDirOf(path: string): string {
  let dir = dirname(path);
  for (;;) {
    if (files.exists(dir ? `${dir}/package.json` : "package.json")) return dir;
    if (!dir) return "";
    dir = dirname(dir);
  }
}

const aliasCache = new Map<string, [string, string[]][]>();

/** Path aliases of the package `dir`: tsconfig/jsconfig `paths`, then `@/` and `~/` as `src/`. */
function aliasesOf(dir: string): [string, string[]][] {
  const cached = aliasCache.get(dir);
  if (cached) return cached;
  const aliases: [string, string[]][] = [];
  for (const name of ["tsconfig.json", "jsconfig.json"]) {
    const path = dir ? `${dir}/${name}` : name;
    if (!files.exists(path)) continue;
    try {
      const json = JSON.parse(files.read(path).replace(/\/\*[\s\S]*?\*\/|(^|[^:"])\/\/.*$/gm, "$1").replace(/,(\s*[}\]])/g, "$1"));
      const options = json.compilerOptions ?? {};
      const base = normalize(`${dir}/${options.baseUrl ?? "."}`);
      for (const [pattern, targets] of Object.entries(options.paths ?? {}) as [string, string[]][]) {
        aliases.push([pattern, targets.map((t) => normalize(`${base}/${t}`))]);
      }
    } catch {
      // An unreadable config adds no aliases.
    }
  }
  const src = normalize(`${dir}/src`);
  aliases.push(["@/*", [`${src}/*`]], ["~/*", [`${src}/*`]]);
  aliasCache.set(dir, aliases);
  return aliases;
}

/** The file an import specifier in `from` names, or null (a package, or not found). */
export function resolveModule(from: string, specifier: string): string | null {
  const candidates: string[] = [];
  if (specifier.startsWith(".")) candidates.push(normalize(`${dirname(from)}/${specifier}`));
  else if (specifier.startsWith("/")) candidates.push(normalize(specifier));
  else {
    for (const [pattern, targets] of aliasesOf(packageDirOf(from))) {
      const star = pattern.indexOf("*");
      if (star < 0) {
        if (pattern === specifier) candidates.push(...targets);
        continue;
      }
      const prefix = pattern.slice(0, star);
      const suffix = pattern.slice(star + 1);
      if (specifier.startsWith(prefix) && specifier.endsWith(suffix)) {
        const middle = specifier.slice(prefix.length, specifier.length - suffix.length);
        candidates.push(...targets.map((t) => t.replace("*", middle)));
      }
    }
  }
  for (const base of candidates) {
    for (const ext of EXTENSIONS) {
      const path = base + ext;
      if (files.exists(path) && /\.(m?[jt]sx?|vue)$/.test(path)) return path;
    }
  }
  return null;
}

// ---------------------------------------------------------------- references

export interface ImportRef {
  /** The module as written: `"vuex"`, `"./auth.module"`. */
  source: string;
  /** `default`, `*` (a namespace or a whole `require()`), or the exported name. */
  imported: string;
  /** The specifier or declarator. */
  node: SgNode;
}

/** The import (or `require()`) that binds `name` at the top of `program`, or null. */
export function importOf(program: SgNode, name: string): ImportRef | null {
  for (const statement of named(program)) {
    if (statement.is("import_statement")) {
      const source = literalString(statement.field("source"));
      if (source === null) continue;
      const clause = named(statement).find((c) => c.is("import_clause"));
      for (const part of named(clause)) {
        if (part.is("identifier") && part.text() === name) return { source, imported: "default", node: part };
        if (part.is("namespace_import") && named(part)[0]?.text() === name) return { source, imported: "*", node: part };
        if (part.is("named_imports")) {
          for (const spec of named(part)) {
            if (!spec.is("import_specifier")) continue;
            const local = spec.field("alias") ?? spec.field("name");
            if (local?.text() === name) return { source, imported: keyName(spec.field("name")) ?? spec.field("name")!.text(), node: spec };
          }
        }
      }
    }
    if (statement.is("lexical_declaration") || statement.is("variable_declaration")) {
      for (const decl of named(statement)) {
        if (!decl.is("variable_declarator")) continue;
        const source = requireSource(decl.field("value"));
        if (source === null) continue;
        const target = decl.field("name");
        const value = unwrap(decl.field("value"))!;
        const prop = value.is("member_expression") ? value.field("property")?.text() : null;
        if (target?.is("identifier") && target.text() === name) return { source, imported: prop ?? "*", node: decl };
        if (target?.is("object_pattern") && !prop) {
          for (const p of named(target)) {
            if (p.is("shorthand_property_identifier_pattern") && p.text() === name) return { source, imported: name, node: decl };
            if (p.is("pair_pattern") && p.field("value")?.text() === name) return { source, imported: keyName(p.field("key")) ?? "", node: decl };
          }
        }
      }
    }
  }
  return null;
}

/** `"x"` for `require("x")` or `require("x").y`. */
export function requireSource(node: SgNode | null | undefined): string | null {
  let n = unwrap(node);
  if (n?.is("member_expression")) n = unwrap(n.field("object"));
  if (!n?.is("call_expression")) return null;
  if (n.field("function")?.text() !== "require") return null;
  return literalString(argsOf(n)[0]);
}

export type Declaration =
  | { kind: "variable"; node: SgNode; value: SgNode | null; pattern: SgNode }
  | { kind: "function"; node: SgNode }
  | { kind: "import"; node: SgNode; ref: ImportRef }
  | { kind: "param"; node: SgNode; fn: SgNode; index: number; pattern: SgNode };

/** Where `id` (an identifier) is declared, searching its enclosing scopes. */
export function declarationOf(id: SgNode): Declaration | null {
  const name = id.text();
  for (const scope of id.ancestors()) {
    if (isFunction(scope)) {
      const params = paramsOf(scope);
      for (let index = 0; index < params.length; index++) {
        if (bindsName(params[index], name)) return { kind: "param", node: params[index], fn: scope, index, pattern: params[index] };
      }
    }
    if (scope.is("statement_block") || scope.is("program") || scope.is("class_body") || scope.is("switch_body")) {
      for (const statement of named(scope)) {
        const found = declaredIn(statement, name);
        if (found) return found;
      }
    }
    if (scope.is("for_statement") || scope.is("for_in_statement")) {
      const found = declaredIn(scope.field("initializer") ?? scope.field("left") ?? scope, name);
      if (found && found.kind === "variable") return found;
    }
    if (scope.is("program")) {
      const ref = importOf(scope, name);
      if (ref && ref.node.is("variable_declarator") === false) return { kind: "import", node: ref.node, ref };
    }
  }
  return null;
}

function declaredIn(statement: SgNode, name: string): Declaration | null {
  let s = statement;
  if (s.is("export_statement")) s = s.field("declaration") ?? s;
  if (s.is("lexical_declaration") || s.is("variable_declaration")) {
    for (const decl of named(s)) {
      if (!decl.is("variable_declarator")) continue;
      const pattern = decl.field("name");
      if (!pattern || !bindsName(pattern, name)) continue;
      if (requireSource(decl.field("value")) !== null) {
        const program = statement.ancestors().find((a) => a.is("program")) ?? statement;
        const ref = importOf(program, name);
        if (ref) return { kind: "import", node: decl, ref };
      }
      return { kind: "variable", node: decl, value: pattern.is("identifier") ? decl.field("value") : null, pattern };
    }
  }
  if ((s.is("function_declaration") || s.is("generator_function_declaration") || s.is("class_declaration")) && s.field("name")?.text() === name) {
    return { kind: "function", node: s };
  }
  return null;
}

function bindsName(pattern: SgNode, name: string): boolean {
  if (pattern.is("identifier") || pattern.is("shorthand_property_identifier_pattern")) return pattern.text() === name;
  if (pattern.is("assignment_pattern")) return bindsName(pattern.field("left")!, name);
  if (pattern.is("rest_pattern")) return named(pattern).some((p) => bindsName(p, name));
  if (pattern.is("pair_pattern")) return bindsName(pattern.field("value")!, name);
  if (pattern.is("object_assignment_pattern")) return bindsName(pattern.field("left")!, name);
  if (pattern.is("object_pattern") || pattern.is("array_pattern")) return named(pattern).some((p) => bindsName(p, name));
  return false;
}

/** The program node above `node`. */
export function programOf(node: SgNode): SgNode {
  return node.ancestors().find((a) => a.is("program")) ?? node.getRoot().root();
}

/**
 * What an expression refers to: identifiers through their `const`
 * declarations and imports (into other files), `a.b` through object
 * literals and namespace imports. Returns the expression itself when it is
 * not a reference, and null when the reference can't be followed.
 */
export function resolveValue(node: SgNode | null | undefined, depth = 0): SgNode | null {
  const n = unwrap(node);
  if (!n || depth > 12) return null;
  if (n.is("identifier") || n.is("shorthand_property_identifier")) {
    const decl = declarationOf(n);
    if (!decl) return null;
    if (decl.kind === "variable") return decl.value ? resolveValue(decl.value, depth + 1) : null;
    if (decl.kind === "function") return decl.node;
    if (decl.kind === "import") return resolveImport(n, decl.ref, depth);
    return null;
  }
  if (n.is("member_expression")) {
    const objectNode = unwrap(n.field("object"));
    const prop = n.field("property")?.text();
    if (!prop) return null;
    if (objectNode?.is("identifier")) {
      const decl = declarationOf(objectNode);
      if (decl?.kind === "import" && decl.ref.imported === "*") {
        const path = resolveModule(fileOf(n), decl.ref.source);
        return path ? resolveExport(path, prop, depth + 1) : null;
      }
    }
    const object = resolveValue(objectNode, depth + 1);
    if (object?.is("object")) return resolveValue(propertyValue(object, prop), depth + 1);
    return null;
  }
  return n;
}

function resolveImport(at: SgNode, ref: ImportRef, depth: number): SgNode | null {
  const path = resolveModule(fileOf(at), ref.source);
  if (!path) return null;
  return resolveExport(path, ref.imported === "*" ? "*" : ref.imported, depth + 1);
}

/** The value `path` exports as `name` (`default` for the default export), or null. */
export function resolveExport(path: string, name: string, depth = 0): SgNode | null {
  if (depth > 12) return null;
  for (const program of rootsOfFile(path)) {
    for (const statement of named(program)) {
      if (statement.is("export_statement")) {
        const source = literalString(statement.field("source"));
        const declaration = statement.field("declaration");
        const isDefault = statement.children().some((c) => c.text() === "default" && !c.isNamed());
        if (isDefault && name === "default") {
          const value = statement.field("value") ?? declaration;
          if (value?.is("function_declaration") || value?.is("class_declaration")) return value;
          return resolveValue(value, depth + 1) ?? unwrap(value);
        }
        if (declaration && !isDefault) {
          if (declaration.is("lexical_declaration") || declaration.is("variable_declaration")) {
            for (const decl of named(declaration)) {
              if (decl.is("variable_declarator") && decl.field("name")?.text() === name) return resolveValue(decl.field("value"), depth + 1) ?? unwrap(decl.field("value"));
            }
          } else if (declaration.field("name")?.text() === name) return declaration;
        }
        const clause = named(statement).find((c) => c.is("export_clause"));
        for (const spec of named(clause)) {
          const local = spec.field("name");
          const exported = keyName(spec.field("alias") ?? local);
          if (exported !== name || !local) continue;
          if (source) {
            const target = resolveModule(path, source);
            return target ? resolveExport(target, keyName(local) ?? local.text(), depth + 1) : null;
          }
          return resolveValue(local, depth + 1);
        }
        if (source && !clause && name !== "default" && statement.text().includes("*")) {
          const target = resolveModule(path, source);
          const found = target ? resolveExport(target, name, depth + 1) : null;
          if (found) return found;
        }
      }
      // CommonJS: module.exports = X, module.exports.name = X, exports.name = X.
      if (statement.is("expression_statement")) {
        const assign = named(statement)[0];
        if (!assign?.is("assignment_expression")) continue;
        const left = assign.field("left")?.text() ?? "";
        if ((name === "default" || name === "*") && left === "module.exports") return resolveValue(assign.field("right"), depth + 1);
        if (left === `module.exports.${name}` || left === `exports.${name}`) return resolveValue(assign.field("right"), depth + 1);
      }
    }
  }
  return null;
}

/** A string an expression holds: a literal, or a `const` or exported constant (across files) that holds one. */
export function stringValue(node: SgNode | null | undefined): { value: string; constant: string | null } | null {
  const n = unwrap(node);
  if (!n) return null;
  const literal = literalString(n);
  if (literal !== null) return { value: literal, constant: null };
  if (n.is("identifier") || n.is("member_expression")) {
    const target = resolveValue(n);
    const value = target ? literalString(target) : null;
    return value === null ? null : { value, constant: n.text() };
  }
  if (n.is("template_string")) {
    // `${PREFIX}/x` with resolvable parts.
    let out = "";
    for (const part of n.children()) {
      if (part.is("string_fragment")) out += part.text();
      else if (part.is("template_substitution")) {
        const inner = stringValue(named(part)[0]);
        if (!inner) return null;
        out += inner.value;
      }
    }
    return { value: out, constant: null };
  }
  if (n.is("binary_expression") && n.field("operator")?.text() === "+") {
    const a = stringValue(n.field("left"));
    const b = stringValue(n.field("right"));
    return a && b ? { value: a.value + b.value, constant: null } : null;
  }
  return null;
}

/**
 * Every string an expression may hold: a string value, either branch of a
 * `?:`, or what a variable is initialized with (when nothing assigns it
 * again). Empty when any branch can't be read.
 */
export function possibleStrings(node: SgNode | null | undefined, depth = 0): string[] {
  const n = unwrap(node);
  if (!n || depth > 8) return [];
  const one = stringValue(n);
  if (one) return [one.value];
  if (n.is("ternary_expression")) {
    const a = possibleStrings(n.field("consequence"), depth + 1);
    const b = possibleStrings(n.field("alternative"), depth + 1);
    return a.length && b.length ? [...new Set([...a, ...b])] : [];
  }
  if (n.is("identifier")) {
    const decl = declarationOf(n);
    if (decl?.kind !== "variable" || !decl.value) return [];
    const scope = decl.node.ancestors().find((a) => isFunction(a) || a.is("program"));
    const reassigned = scope?.findAll({ rule: { kind: "assignment_expression" } }).some((a) => a.field("left")?.text() === n.text());
    return reassigned ? [] : possibleStrings(decl.value, depth + 1);
  }
  return [];
}
