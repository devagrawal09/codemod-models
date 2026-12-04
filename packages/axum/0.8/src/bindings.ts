// Which Axum item a name in Rust code is: through `use` items (aliases,
// groups, globs, `self`), full paths, the crate's Cargo name for axum, and
// `pub use` re-exports in the crate's own modules. Never by bare name: a
// local `fn get()` is not Axum's.
import { parse, type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { files } from "codemod/files";
import { canonicalOf, CRATES, isModule } from "./api.ts";
import { crateNames, manifestOf } from "./cargo.ts";
import { fileOf, perFile } from "./syntax.ts";

/** What a scope's `use` items bring in. */
interface Uses {
  names: Map<string, string[]>;
  globs: string[][];
  /** Names bound by `pub use` (re-exported). */
  public: Set<string>;
  publicGlobs: string[][];
}

/** The segments a path node spells: `a::b::c` → [a, b, c]; `::a` starts with "". */
export function segmentsOf(node: SgNode | null | undefined): string[] | null {
  if (!node) return null;
  const kind = node.kind();
  if (kind === "identifier" || kind === "type_identifier" || kind === "field_identifier" || kind === "crate" || kind === "self" || kind === "super" || kind === "metavariable") {
    return [node.text()];
  }
  if (kind === "generic_type" || kind === "generic_function") return segmentsOf(node.field("type") ?? node.field("function"));
  if (kind === "scoped_identifier" || kind === "scoped_type_identifier") {
    const path = node.field("path");
    const name = node.field("name");
    if (!name) return null;
    if (!path) return ["", name.text()];
    if (path.is("bracketed_type")) return null; // <T as Trait>::x
    const head = segmentsOf(path);
    return head ? [...head, name.text()] : null;
  }
  return null;
}

function collectUse(node: SgNode, prefix: string[], into: Uses, pub: boolean): void {
  const kind = node.kind();
  if (kind === "use_as_clause") {
    const path = segmentsOf(node.field("path"));
    const alias = node.field("alias")?.text();
    if (path && alias && alias !== "_") bind(into, alias, [...prefix, ...path], pub);
    return;
  }
  if (kind === "scoped_use_list") {
    const path = node.field("path");
    const head = path ? segmentsOf(path) : [];
    const list = node.field("list");
    if (head && list) collectUse(list, [...prefix, ...head], into, pub);
    return;
  }
  if (kind === "use_list") {
    for (const child of node.children()) if (child.isNamed()) collectUse(child, prefix, into, pub);
    return;
  }
  if (kind === "use_wildcard") {
    const path = node.children().find((c) => c.isNamed());
    const head = path ? segmentsOf(path) : [];
    if (head) {
      into.globs.push([...prefix, ...head]);
      if (pub) into.publicGlobs.push([...prefix, ...head]);
    }
    return;
  }
  if (kind === "self") {
    if (prefix.length) bind(into, prefix.at(-1)!, prefix, pub);
    return;
  }
  const path = segmentsOf(node);
  if (path) bind(into, path.at(-1)!, [...prefix, ...path], pub);
}

function bind(into: Uses, name: string, path: string[], pub: boolean): void {
  into.names.set(name, path);
  if (pub) into.public.add(name);
}

/** The `use` items directly in a scope (a file, a `mod` body or a block). */
function usesOf(scope: SgNode): Uses {
  const uses: Uses = { names: new Map(), globs: [], public: new Set(), publicGlobs: [] };
  for (const item of scope.children()) {
    if (item.is("use_declaration")) {
      const pub = item.children().some((c) => c.is("visibility_modifier"));
      const arg = item.field("argument");
      if (arg) collectUse(arg, [], uses, pub);
    } else if (item.is("extern_crate_declaration")) {
      const name = item.field("name")?.text();
      const alias = item.field("alias")?.text();
      if (name && alias) bind(uses, alias, [name], false);
    }
  }
  return uses;
}

const ITEM_KINDS = new Set(["function_item", "struct_item", "enum_item", "type_item", "const_item", "static_item", "mod_item", "trait_item", "union_item", "macro_definition"]);

/** Names a scope declares itself: they shadow globs. */
function declaredIn(scope: SgNode): Set<string> {
  const names = new Set<string>();
  for (const item of scope.children()) if (ITEM_KINDS.has(String(item.kind()))) {
    const name = item.field("name")?.text();
    if (name) names.add(name);
  }
  return names;
}

/** Scopes around a node, innermost first: blocks, `mod` bodies, the file. */
function scopesOf(node: SgNode): SgNode[] {
  const scopes: SgNode[] = [];
  for (let n: SgNode | null = node.parent(); n; n = n.parent()) {
    if (n.is("block") || n.is("declaration_list") || n.is("source_file")) {
      // An impl or trait body is not a module scope: names come from the enclosing module.
      const owner = n.parent();
      if (n.is("declaration_list") && owner && !owner.is("mod_item")) continue;
      scopes.push(n);
    }
  }
  return scopes;
}

/** The Rust names of the crates this model reads, for the crate `file` is in (a `package = "axum"` rename adds one). */
const crateAliases = perFile((root) => {
  const manifest = manifestOf(fileOf(root));
  const aliases = new Map<string, string>();
  for (const crate of CRATES) {
    const cargo = crate.replaceAll("_", "-");
    for (const name of crateNames(manifest, cargo)) aliases.set(name, crate);
  }
  return aliases;
});

/**
 * The full path a path node names, starting at a crate (`["axum", "routing",
 * "get"]`), or at `crate` for the crate's own items; null when it names a
 * local binding, a local item, or nothing this model can follow.
 */
export function resolvePath(node: SgNode): string[] | null {
  const segments = segmentsOf(node);
  if (!segments) return null;
  return resolveSegments(node, segments, 0);
}

function resolveSegments(at: SgNode, segments: string[], depth: number): string[] | null {
  if (depth > 6) return null;
  const aliases = crateAliases(at);
  const [first, ...rest] = segments;
  if (first === "") {
    const crate = aliases.get(rest[0]);
    return crate ? [crate, ...rest.slice(1)] : rest;
  }
  if (first === "crate" || first === "self" || first === "super") return followReexport(at, segments, depth);
  for (const scope of scopesOf(at)) {
    const uses = usesOf(scope);
    const bound = uses.names.get(first);
    if (bound) {
      const full = [...bound, ...rest];
      if (full[0] === "crate" || full[0] === "self" || full[0] === "super") return followReexport(scope, full, depth);
      const crate = aliases.get(full[0]);
      return crate ? [crate, ...full.slice(1)] : full;
    }
    if (declaredIn(scope).has(first)) return null;
    for (const glob of uses.globs) {
      const crate = aliases.get(glob[0]) ?? glob[0];
      const candidate = [crate, ...glob.slice(1), ...segments];
      if (canonicalOf(candidate) || isModule(candidate)) return candidate;
    }
  }
  const crate = aliases.get(first);
  if (crate) return [crate, ...rest];
  return null;
}

/**
 * `crate::web::Json` where `web` has `pub use axum::Json;`: the path it
 * re-exports. Finds the module's file with the semantic module resolver.
 */
function followReexport(at: SgNode, segments: string[], depth: number): string[] | null {
  if (segments.length < 2) return segments;
  const name = segments.at(-1)!;
  const modulePath = segments.slice(0, -1).join("::");
  let target: string | null = null;
  try {
    target = symbols("rust").resolveModule(fileOf(at), modulePath);
  } catch {
    return segments;
  }
  if (!target) return segments;
  const relative = relativeTo(at, target);
  if (!relative || !files.exists(relative)) return segments;
  const root = parse({ path: relative, text: files.read(relative), language: "rust" }).root();
  const uses = usesOf(root);
  const bound = uses.public.has(name) ? uses.names.get(name) : undefined;
  if (bound) return resolveSegments(root, bound, depth + 1) ?? segments;
  for (const glob of uses.publicGlobs) {
    const resolved = resolveSegments(root, [...glob, name], depth + 1);
    if (resolved && canonicalOf(resolved)) return resolved;
  }
  return segments;
}

/** `target` (absolute, from the module resolver) relative to the target directory, using `at`'s file to find it. */
function relativeTo(at: SgNode, target: string): string | null {
  const root = at.getRoot();
  const absolute = root.filename();
  const relative = fileOf(at);
  if (!absolute.endsWith(relative)) return target;
  const base = absolute.slice(0, absolute.length - relative.length);
  return target.startsWith(base) ? target.slice(base.length) : null;
}

/** The canonical Axum item a path node names (`axum::routing::get`), or null. */
export function apiOf(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  const path = resolvePath(node);
  return path ? canonicalOf(path) : null;
}

/** Whether a path node names `api` (a canonical path). */
export function isApi(node: SgNode | null | undefined, api: string): boolean {
  return apiOf(node) === api;
}

/** The node naming the type a type node is (its base, without generics or references). */
export function typeBase(type: SgNode | null | undefined): SgNode | null {
  let t = type ?? null;
  while (t && (t.is("reference_type") || t.is("generic_type"))) t = t.field("type");
  return t;
}

/** A type's generic arguments (`Path<(u32, String)>` → the tuple type). */
export function typeArguments(type: SgNode | null | undefined): SgNode[] {
  if (!type?.is("generic_type")) return [];
  return (type.field("type_arguments")?.children() ?? []).filter((c) => c.isNamed() && !c.is("lifetime"));
}

/** An Axum use in a file: a path naming an Axum item. */
export interface ApiRef {
  node: SgNode;
  /** The canonical path of the item. */
  api: string;
}

/** Every path in `node`'s subtree that names an Axum item (in code, types and `use` items' leaves are skipped). */
export function findApiRefs(node: SgNode): ApiRef[] {
  const refs: ApiRef[] = [];
  const candidates = node.findAll({
    rule: {
      any: [{ kind: "identifier" }, { kind: "type_identifier" }, { kind: "scoped_identifier" }, { kind: "scoped_type_identifier" }],
      not: { inside: { kind: "use_declaration", stopBy: "end" } },
    },
  });
  for (const c of candidates) {
    // Only the whole path: skip the parts of a longer one.
    const parent = c.parent();
    if (parent && (parent.is("scoped_identifier") || parent.is("scoped_type_identifier")) && parent.field("path")?.range().start.index === c.range().start.index && parent.field("path")?.range().end.index === c.range().end.index) continue;
    const api = apiOf(c);
    if (api) refs.push({ node: c, api });
  }
  return refs;
}

/**
 * The item a name refers to (a `fn`, `const`, `static`, `struct`...): one
 * declared in a scope around it in the same file, else what the semantic
 * analysis finds (another module of the crate). Null for locals and for
 * items outside the workspace.
 */
export function itemOf(node: SgNode, kinds: readonly string[]): SgNode | null {
  const segments = segmentsOf(node);
  if (!segments) return null;
  if (segments.length === 1) {
    // A bare name is declared in a scope around it, imported by a `use`, or
    // comes in through a glob; anything else is a local or the prelude.
    let viaGlob = false;
    for (const scope of scopesOf(node)) {
      for (const item of scope.children()) {
        if (kinds.includes(String(item.kind())) && item.field("name")?.text() === segments[0]) return item;
      }
      const uses = usesOf(scope);
      const bound = uses.names.get(segments[0]);
      if (bound) {
        if (!["crate", "self", "super"].includes(bound[0])) return null;
        viaGlob = true;
        break;
      }
      if (uses.globs.some((g) => ["crate", "self", "super"].includes(g[0]))) viaGlob = true;
    }
    if (!viaGlob) return null;
  } else if (!["crate", "self", "super"].includes(segments[0])) {
    // `module::item`: a module of this crate (declared with `mod`), not another crate.
    const resolved = resolvePath(node);
    if (resolved) return null;
  }
  const name = node.is("scoped_identifier") ? node.field("name") : node;
  let found: SgNode | null = null;
  try {
    found = symbols("rust").definition.get(name ?? node)?.[0]?.node ?? null;
  } catch {
    return null;
  }
  for (let n = found; n; n = n.parent()) if (kinds.includes(String(n.kind()))) return n;
  return null;
}
