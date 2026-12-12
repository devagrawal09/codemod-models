import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { FUNCTION_KINDS, is, named, programOf, stringValue, walk, type Node } from "./ast.ts";
import { findCommonJsReferences, findExportAssignments, findFileMetaUses, findRequireMembers, findRequires } from "./commonjs.ts";
import { findImports } from "./esm.ts";
import { syntaxOf } from "./kind.ts";
import { resolveRequire } from "./specifiers.ts";

/** What stands between a CommonJS file and ESM. */
export type HazardKind =
  /** ESM and CommonJS syntax in one file. */
  | "mixed-syntax"
  /** `require(variable)`: no static import can say it. */
  | "dynamic-require"
  /** A static require in an `if`, `try` or block at the top level: an import would load it always. */
  | "conditional-require"
  /** A require in a function body: it loads on call, an import would load it up front. */
  | "nested-require"
  /** A top-level require after a statement with side effects: imports are hoisted above it. */
  | "late-require"
  /** `require("./x.json")`: ESM needs `with { type: "json" }` (or `createRequire`). */
  | "json-require"
  /** `require.cache`, `require.main`, `require.extensions`, `require.resolve`. */
  | "require-cache" | "require-main" | "require-extensions" | "require-resolve"
  /** `require` passed around as a value. */
  | "require-value"
  /** `module.id`, `module.parent`, `module.children`... */
  | "module-member"
  /** `module` passed around as a value. */
  | "module-value"
  /** `exports[key] = ...`. */
  | "computed-export"
  /** One name assigned more than once: ESM exports are bound once. */
  | "export-reassigned"
  /** `module.exports = ...` and named exports in one file. */
  | "default-and-named"
  /** An export written inside a function, a condition or an expression. */
  | "nested-export"
  /** `exports.x` read back, or `exports` passed around. */
  | "exports-read"
  /** `Object.defineProperty(exports, ...)`. */
  | "defined-export"
  /** `__dirname`/`__filename` assigned. */
  | "dirname-write"
  /** `this` at the top level (`module.exports` in CommonJS, `undefined` in ESM). */
  | "top-level-this"
  /** `this` in a plain function of a sloppy-mode file: ESM is always strict. */
  | "sloppy-this"
  /** `return` at the top level (legal in the CommonJS wrapper only). */
  | "top-level-return"
  /** `arguments` at the top level (the CommonJS wrapper's). */
  | "top-level-arguments"
  /** `with` and `delete identifier`, which strict mode forbids. */
  | "with-statement" | "delete-identifier";

export interface Hazard {
  kind: HazardKind;
  node: Node;
  /** 1-based. */
  line: number;
}

function hazard(kind: HazardKind, node: Node): Hazard {
  return { kind, node, line: node.range().start.line + 1 };
}

/** Whether the file starts with a `"use strict"` directive. */
export function isStrict(root: Node): boolean {
  for (const statement of named(programOf(root))) {
    if (statement.kind() === "hash_bang_line") continue;
    const expression = statement.kind() === "expression_statement" ? named(statement)[0] : undefined;
    if (!is(expression, "string")) return false;
    if (stringValue(expression) === "use strict") return true;
  }
  return false;
}

function enclosingFunction(node: Node): Node | null {
  for (let p = node.parent(); p; p = p.parent()) {
    if (p.kind() === "class_body") return p;
    if (FUNCTION_KINDS.has(p.kind()) && p.kind() !== "arrow_function") return p;
  }
  return null;
}

/** Everything in the file that a CommonJS to ESM move has to deal with, in source order. */
export function findHazards(root: Node): Hazard[] {
  const program = programOf(root);
  const out: Hazard[] = [];
  const syntax = syntaxOf(program);
  if (syntax.esm && syntax.commonjs) out.push(hazard("mixed-syntax", program));
  for (const r of findRequires(program)) {
    if (r.shadowed) continue;
    if (!r.static) out.push(hazard("dynamic-require", r.node));
    else if (r.inFunction) out.push(hazard("nested-require", r.node));
    else if (!r.topLevel) out.push(hazard("conditional-require", r.node));
    else if (r.late) out.push(hazard("late-require", r.node));
    if (r.json) out.push(hazard("json-require", r.node));
  }
  for (const m of findRequireMembers(program)) {
    if (m.shadowed) continue;
    const kind = ({ cache: "require-cache", main: "require-main", extensions: "require-extensions", resolve: "require-resolve" } as const)[m.member as "cache"];
    if (kind) out.push(hazard(kind, m.node));
  }
  for (const ref of findCommonJsReferences(program)) {
    if (ref.shadowed) continue;
    if (ref.role === "require-value") out.push(hazard("require-value", ref.node));
    if (ref.role === "module-member") out.push(hazard("module-member", ref.node.parent()!));
    if (ref.role === "module-value") out.push(hazard("module-value", ref.node));
    if (ref.role === "exports-read") out.push(hazard("exports-read", ref.node));
  }
  const exportsFound = findExportAssignments(program);
  for (const e of exportsFound) {
    if (e.form === "computed") out.push(hazard("computed-export", e.node));
    if (e.form === "define") out.push(hazard("defined-export", e.node));
    if (e.reassigned) out.push(hazard("export-reassigned", e.node));
    if (!e.topLevel && e.form !== "define") out.push(hazard("nested-export", e.node));
  }
  const defaults = exportsFound.filter((e) => e.name === "default");
  if (defaults.length && exportsFound.some((e) => e.name !== "default")) out.push(hazard("default-and-named", defaults[0]!.node));
  for (const u of findFileMetaUses(program)) {
    if ((u.name === "__dirname" || u.name === "__filename") && !u.shadowed && u.access === "write") out.push(hazard("dirname-write", u.node));
  }
  const strict = isStrict(program);
  for (const node of walk(program)) {
    const kind = node.kind();
    if (kind === "this") {
      const fn = enclosingFunction(node);
      if (!fn) out.push(hazard("top-level-this", node));
      else if (!strict && fn.kind() !== "class_body" && !node.ancestors().some((a) => a.kind() === "class_body")) out.push(hazard("sloppy-this", node));
    } else if (kind === "return_statement" && !node.ancestors().some((a) => FUNCTION_KINDS.has(a.kind()))) out.push(hazard("top-level-return", node));
    else if (kind === "identifier" && node.text() === "arguments" && !enclosingFunction(node)) out.push(hazard("top-level-arguments", node));
    else if (kind === "with_statement") out.push(hazard("with-statement", node));
    else if (kind === "unary_expression" && /^delete\s/.test(node.text()) && node.field("argument")?.kind() === "identifier") out.push(hazard("delete-identifier", node));
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** Relative modules one file loads statically (requires, imports, re-exports), resolved to target paths. */
export function localDependencies(root: Node, path: string): string[] {
  const program = programOf(root);
  const specifiers = [
    ...findRequires(program).filter((r) => r.static && !r.shadowed && r.specifierKind === "relative").map((r) => r.specifier!),
    ...findImports(program).filter((i) => i.form !== "dynamic" && !i.typeOnly && i.specifierKind === "relative").map((i) => i.specifier!),
  ];
  const out = new Set<string>();
  for (const s of specifiers) {
    const resolved = resolveRequire(path, s);
    if (resolved) out.add(resolved.path);
  }
  return [...out];
}

/**
 * Import cycles among `paths` (target-relative JavaScript and TypeScript files): each cycle as its files, in
 * load order from its first path. Reads and parses every file; meant for a package, not a monorepo.
 */
export function findCycles(paths: string[]): string[][] {
  const graph = new Map<string, string[]>();
  const wanted = new Set(paths);
  for (const path of paths) {
    let text: string;
    try {
      text = files.read(path);
    } catch {
      continue;
    }
    const language = /\.(ts|mts|cts)$/.test(path) ? "typescript" : "tsx";
    const root = parse(language, text).root();
    graph.set(path, localDependencies(root, path).filter((p) => wanted.has(p)));
  }
  /** Tarjan's strongly connected components. */
  let index = 0;
  const indices = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const cycles: string[][] = [];
  const visit = (v: string) => {
    indices.set(v, index);
    low.set(v, index++);
    stack.push(v);
    onStack.add(v);
    for (const w of graph.get(v) ?? []) {
      if (!indices.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, indices.get(w)!));
    }
    if (low.get(v) === indices.get(v)) {
      const component: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        component.push(w);
      } while (w !== v);
      if (component.length > 1 || (graph.get(v) ?? []).includes(v)) cycles.push(component.reverse());
    }
  };
  for (const path of [...graph.keys()].sort()) if (!indices.has(path)) visit(path);
  return cycles;
}
