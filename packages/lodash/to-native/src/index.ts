import type { Edit, SgNode as Node } from "codemod/ast-grep";
import { moduleKindOf, removeLoad, stringValue } from "@codemod-models/js-modules-1";
import { bindingBlocker, inspect, type LodashBinding, type LodashCall } from "@codemod-models/lodash-4";

function named(node: Node | null): Node[] {
  return node?.children().filter((child) => child.isNamed() && child.kind() !== "comment") ?? [];
}

function denseArray(node: Node): boolean {
  if (node.kind() !== "array") return false;
  let wantElement = true;
  for (const child of node.children().slice(1, -1)) {
    if (child.kind() === "comment") continue;
    if (child.kind() === ",") {
      if (wantElement) return false;
      wantElement = true;
    } else {
      if (!wantElement || !child.isNamed() || child.kind() === "spread_element") return false;
      wantElement = false;
    }
  }
  return true;
}

function plainObject(node: Node): boolean {
  if (node.kind() !== "object") return false;
  return named(node).every((part) => {
    if (part.kind() !== "pair") return false;
    const key = part.field("key");
    if (!key || !["property_identifier", "number", "string"].includes(key.kind())) return false;
    const raw = key.text();
    if (/[\\\r\n]/.test(raw)) return false;
    return !["__proto__", "constructor", "length"].includes(key.kind() === "string" ? stringValue(key)! : raw);
  });
}

// A fresh array cannot escape via a zero-/one-argument arrow's parameter list.
function unaryArrow(node: Node): boolean {
  if (node.kind() !== "arrow_function" || node.children().some((n) => n.kind() === "async")) return false;
  const single = node.field("parameter");
  if (single) return single.kind() === "identifier";
  const parameters = node.field("parameters");
  if (!parameters) return false;
  const [first, ...rest] = named(parameters);
  return !first || (!rest.length && (first.kind() === "identifier" ||
    (first.kind() === "required_parameter" && first.field("pattern")?.kind() === "identifier" && !first.field("value"))));
}

function nativeText(call: LodashCall, { method }: LodashBinding, objectReference: boolean, typed: boolean): string | null {
  const { args } = call;
  if (call.optional || call.comments || call.typeArguments || !args.length ||
      args.some((a) => a.kind() === "spread_element")) return null;
  const [first, second, third] = args;
  const text = (nodes: Node[]) => nodes.map((n) => n.text()).join(", ");
  switch (method) {
    case "map":
    case "filter":
    case "find":
      return args.length === 2 && denseArray(first) && unaryArrow(second)
        ? `(${first.text()}).${method}(${second.text()})` : null;
    case "includes":
      if (args.length !== 2 && args.length !== 3) return null;
      if (third && !/^-?(?:0|[1-9][0-9]*)$/.test(third.text())) return null;
      if (denseArray(first)) {
        // Unlike the native signature, Lodash can admit a needle wider than the array element type.
        if (typed) return null;
      } else {
        if (first.kind() !== "string" || second.kind() !== "string") return null;
        // Lodash translates negative offsets, and does not clamp overlong offsets for an empty needle.
        const source = stringValue(first);
        if (third && (third.text().startsWith("-") || source === null || Number(third.text()) > source.length)) return null;
      }
      return `(${first.text()}).includes(${text(args.slice(1))})`;
    case "keys":
    case "values":
      return !objectReference && args.length === 1 &&
        (plainObject(first) || denseArray(first) || first.kind() === "string")
        ? `Object.${method}(${first.text()})` : null;
    case "assign":
      return !objectReference && args.length >= 2 && args.every(plainObject)
        ? `Object.assign(${text(args)})` : null;
    default:
      return null;
  }
}

function start(node: Node): number {
  return node.range().start.index;
}

function expressionStatement(node: Node): Node | null {
  for (let parent = node.parent(); parent && start(parent) === start(node); parent = parent.parent()) {
    if (parent.kind() === "expression_statement") return parent;
  }
  return null;
}

/** A replacement starting with `(` can be mistaken for a continuation of the previous statement. */
function boundary(call: Node, text: string): string {
  if (!text.startsWith("(")) return text;
  const stmt = expressionStatement(call);
  if (!stmt) return text;
  const parent = stmt.parent();
  if (!parent || !["program", "statement_block", "switch_case", "switch_default"].includes(parent.kind())) return text;
  const prev = named(parent).findLast((node) => start(node) < start(stmt));
  return prev && !prev.text().endsWith(";") ? `;${text}` : text;
}

function directiveLike(node: Node): boolean {
  return node.kind() === "expression_statement" && named(node)[0]?.kind() === "string";
}

interface Candidate { call: Node; text: string; item: LodashBinding }
export interface Migration {
  changes: Edit[];
  migrated: number;
  removed: number;
}

/** Return a batch of safe call and load edits. Skips are silent and never add TODOs to source. */
export function migrateFile(root: Node): Migration {
  const file = inspect(root);
  const path = root.getRoot().relativeFilename();
  const typed = /\.(?:[cm]?ts|tsx)$/i.test(path);
  const statements = named(root);
  const requires = new Set(file.bindings.filter((item) =>
    item.form === "const-require" && item.method && !item.module.startsWith("lodash-es/")).map((item) => start(item.node)));
  const moduleKind = requires.size ? moduleKindOf(root, path) : null;
  const leadingRequires = new Set<number>();
  if (moduleKind?.kind === "commonjs" && !moduleKind.syntax.esm) {
    for (const node of statements) {
      if (requires.has(start(node))) leadingRequires.add(start(node));
      else if (!directiveLike(node) && node.kind() !== "hash_bang_line") break;
    }
  }
  const candidates: Candidate[] = [];
  for (const item of file.bindings) {
    if (bindingBlocker(file, item)) continue;
    if (item.form === "const-require") {
      // Only migrate a load in the leading prefix, before any app code can call the local in its TDZ.
      if (!leadingRequires.has(start(item.node)) ||
          item.calls.some(({ node }) => start(node) < item.node.range().end.index)) continue;
    }
    for (const call of item.calls) {
      const text = nativeText(call, item, file.objectReference, typed);
      if (text !== null) candidates.push({ call: call.node, text, item });
    }
  }

  // Don't commit either side of an overlap. Sorting by start lets us check an enclosing candidate
  // via the furthest prior end, and a candidate inside this one via its immediate successor.
  candidates.sort((a, b) => start(a.call) - start(b.call));
  const changes: Edit[] = [];
  const changed = new Map<LodashBinding, number>();
  let priorEnd = -1;
  for (const [i, c] of candidates.entries()) {
    const end = c.call.range().end.index;
    const next = candidates[i + 1];
    if (priorEnd <= start(c.call) && (!next || start(next.call) >= end)) {
      changes.push(c.call.replace(boundary(c.call, c.text)));
      changed.set(c.item, (changed.get(c.item) ?? 0) + 1);
    }
    priorEnd = Math.max(priorEnd, end);
  }

  const removable = [...changed].filter(([item, count]) => count === item.calls.length).map(([item]) => item);
  const removeStarts = new Set(removable.map((item) => start(item.node)));
  const remaining = statements.filter((node) => !removeStarts.has(start(node)));
  let needMarker = !remaining.some((node) => ["import_statement", "export_statement"].includes(node.kind()));
  let removed = 0;
  for (const item of removable) {
    const at = start(item.node);
    const previous = remaining.findLast((node) => start(node) < at);
    const next = remaining.find((node) => start(node) > at);
    // Retain a boundary if removing a load could join the surrounding statements or expose a directive.
    const between = previous && !previous.text().endsWith(";") && next;
    const exposesDirective = next && directiveLike(next) &&
      remaining.filter((node) => start(node) < start(next)).every((node) => directiveLike(node) || node.kind() === "hash_bang_line");
    const keepModule = needMarker && item.form === "default-import";
    const edit = removeLoad(item.load, keepModule ? "module-marker" : between || exposesDirective ? "empty-statement" : undefined);
    if (!edit) continue;
    if (keepModule) needMarker = false;
    changes.push(edit);
    removed++;
  }
  return { changes, migrated: changes.length - removed, removed };
}
