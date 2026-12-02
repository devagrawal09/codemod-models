import type { SgNode } from "codemod/ast-grep";
import { constValueOf, functionOf, objectLiteralOf, propertyOf, propertyValue, returnedExpression, stringValue, unwrap } from "./syntax.ts";

export type KeyValue = string | number | boolean | null;

export interface KeyPart {
  /** Where the part is written: in the key's own array, or in the factory or `const` it came from. */
  node: SgNode;
  /** `object` and `dynamic` parts have no `value`. */
  kind: "string" | "number" | "boolean" | "null" | "object" | "dynamic";
  value?: KeyValue;
  /** True when the part is written outside the key's own array (a key factory or a `const`), so editing it changes every key built from there. */
  shared: boolean;
}

export interface QueryKey {
  /** The key expression as written where it is used. */
  node: SgNode;
  parts: KeyPart[];
  /** False when a spread, reference or call couldn't be followed: the key may have parts after the last one listed. */
  complete: boolean;
}

const MAX_DEPTH = 8;

function partOf(element: SgNode, shared: boolean): KeyPart {
  const node = unwrap(element);
  const kind = node.kind();
  const text = stringValue(node);
  if (text !== null) return { node, kind: "string", value: text, shared };
  if (kind === "number") return { node, kind: "number", value: Number(node.text()), shared };
  if (kind === "true" || kind === "false") return { node, kind: "boolean", value: kind === "true", shared };
  if (kind === "null") return { node, kind: "null", value: null, shared };
  if (kind === "object") return { node, kind: "object", shared };
  if (kind === "identifier") {
    const value = constValueOf(node);
    if (value && value.kind() !== "array" && value.kind() !== "object") {
      const resolved = partOf(value, true);
      if (resolved.kind !== "dynamic") return resolved;
    }
  }
  return { node, kind: "dynamic", shared };
}

/** The elements an expression gives as a key: an array literal, or what a reference or factory call holds. */
function expand(expr: SgNode, shared: boolean, depth: number): { parts: KeyPart[]; complete: boolean } | null {
  if (depth > MAX_DEPTH) return null;
  const node = unwrap(expr);
  switch (node.kind()) {
    case "array": {
      const parts: KeyPart[] = [];
      for (const element of node.children().filter((c) => c.isNamed() && c.kind() !== "comment")) {
        if (element.kind() === "spread_element") {
          const inner = element.children().find((c) => c.isNamed());
          const spread = inner ? expand(inner, true, depth + 1) : null;
          if (!spread) return { parts, complete: false };
          parts.push(...spread.parts);
          if (!spread.complete) return { parts, complete: false };
        } else parts.push(partOf(element, shared));
      }
      return { parts, complete: true };
    }
    case "identifier": {
      const value = constValueOf(node);
      return value ? expand(value, true, depth + 1) : null;
    }
    case "member_expression": {
      const holder = node.field("object") ? objectLiteralOf(node.field("object")!) : null;
      const value = propertyValue(propertyOf(holder, node.field("property")?.text() ?? ""));
      return value && value.kind() !== "method_definition" ? expand(value, true, depth + 1) : null;
    }
    case "arrow_function":
    case "function_expression": {
      // Solid's keys are accessors: `queryKey: () => ['todos', id()]`.
      const returned = returnedExpression(node);
      return returned ? expand(returned, shared, depth + 1) : null;
    }
    case "call_expression": {
      const callee = node.field("function");
      const fn = callee ? functionOf(callee) : null;
      const returned = fn ? returnedExpression(fn) : null;
      // Parameters inside the factory read as dynamic parts: `detail: (id) => [...todoKeys.all, id]`.
      return returned ? expand(returned, true, depth + 1) : null;
    }
    default:
      return null;
  }
}

/** True when an expression gives a key (an array, an accessor returning one, or a reference or factory call that does), not an options object. */
export function isKeyExpression(node: SgNode): boolean {
  return expand(node, false, 0) !== null;
}

/** The query key an expression is, following `const`s, spreads and key factories (`todoKeys.detail(id)`) across files. */
export function queryKeyOf(node: SgNode | null | undefined): QueryKey | null {
  if (!node) return null;
  const found = expand(node, false, 0);
  if (!found) return { node, parts: [], complete: false };
  return { node, parts: found.parts, complete: found.complete };
}

export type KeyMatch = "match" | "no" | "unsure";

/**
 * How `key` matches `prefix` under Query's partial matching (a filter's
 * `queryKey` matches every key that starts with it), or exactly. `unsure`
 * when a dynamic part, an object part or an unfollowed reference stands where
 * it decides.
 */
export function keyMatches(key: QueryKey, prefix: readonly KeyValue[], options: { exact?: boolean } = {}): KeyMatch {
  let unsure = false;
  for (let i = 0; i < prefix.length; i++) {
    const part = key.parts[i];
    if (!part) {
      if (key.complete) return "no";
      unsure = true;
      break;
    }
    if (part.kind === "dynamic") unsure = true;
    else if (part.kind === "object") return "no";
    else if (part.value !== prefix[i]) return "no";
  }
  if (options.exact) {
    if (key.parts.length > prefix.length) return "no";
    if (!key.complete) unsure = true;
  }
  return unsure ? "unsure" : "match";
}

/** The parts of a key as a readable string, `['todos', <dynamic>, 'comments']`. */
export function describeKey(key: QueryKey): string {
  const parts = key.parts.map((p) => (p.kind === "dynamic" ? "<dynamic>" : p.kind === "object" ? "{...}" : JSON.stringify(p.value)));
  return `[${parts.join(", ")}${key.complete ? "" : ", ..."}]`;
}

