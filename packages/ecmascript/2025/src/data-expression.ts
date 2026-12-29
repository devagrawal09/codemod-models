import type { SgNode } from "codemod/ast-grep";

/** A bounded, non-evaluating description of an immutable data expression. */
export type DataKind = "string" | "optional-string" | "boolean" | "strings" | "json" | "data-array";
export type DataBindings = ReadonlyMap<string, DataKind>;

const named = (node: SgNode) => node.children().filter(child => child.isNamed() && child.kind() !== "comment");
const noGuards = new Set<string>();
/** Caller-proved stable, side-effect-free optional string reads. Equal keys denote the same read. */
export type StringSource = (node: SgNode | null) => string | null;

/**
 * Recognize only data made from strings, arrays of strings and optional string reads.
 * The caller must provide bindings established immutable and without intervening
 * writes, and prove any ambient reads. This is not an evaluator and
 * does not prove anything about expressions it returns null for.
 */
export function dataExpression(node: SgNode | null, bindings: DataBindings, stringSource: StringSource | null = null, allowBoolean = false): DataKind | null {
  return classify(node, bindings, stringSource, allowBoolean, noGuards);
}

function classify(
  node: SgNode | null, bindings: DataBindings, stringSource: StringSource | null,
  allowBoolean: boolean, trueKeys: ReadonlySet<string>,
): DataKind | null {
  if (!node) return null;
  const children = named(node);
  const kindOf = (child: SgNode | null) => classify(child, bindings, stringSource, allowBoolean, trueKeys);
  switch (node.kind()) {
    case "string": return "string";
    case "true":
    case "false": return "boolean";
    case "null": return "json";
    case "number":
      return /^(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(node.text()) && Number.isFinite(Number(node.text())) ? "json" : null;
    case "identifier":
    case "shorthand_property_identifier": return bindings.get(node.text()) ?? null;
    case "parenthesized_expression":
    case "as_expression":
    case "satisfies_expression": return kindOf(children[0] ?? null);
    case "type_assertion": return kindOf(children.at(-1) ?? null);
    case "member_expression": {
      const key = stringSource?.(node) ?? null;
      return key === null ? null : trueKeys.has(key) ? "string" : "optional-string";
    }
    case "binary_expression": {
      if (node.field("operator")?.text() !== "??") return null;
      const left = kindOf(node.field("left"));
      const right = kindOf(node.field("right"));
      return (left === "optional-string" || left === "string") && right === "string" ? "string" : null;
    }
    case "ternary_expression": {
      const test = node.field("condition");
      const condition = kindOf(test);
      const key = stringSource?.(test) ?? null;
      const yes = key === null ? kindOf(node.field("consequence")) :
        classify(node.field("consequence"), bindings, stringSource, allowBoolean,
          new Set([...trueKeys, key]));
      const no = kindOf(node.field("alternative"));
      if (!condition || !yes || !no) return null;
      if (yes === no) return yes;
      return [yes, no].every(kind => kind === "string" || kind === "optional-string") ? "optional-string" : null;
    }
    case "template_string": {
      for (const child of children) {
        if (child.kind() !== "template_substitution") continue;
        const value = named(child);
        if (value.length !== 1 || !["string", "optional-string"].includes(kindOf(value[0]!) ?? "")) return null;
      }
      return "string";
    }
    case "object": {
      for (const pair of children) {
        if (pair.kind() !== "pair") return null;
        const key = pair.field("key");
        const name = key?.text() ?? "";
        if (key?.kind() !== "property_identifier" || name === "__proto__") return null;
        const value = kindOf(pair.field("value"));
        if (!value || value === "optional-string") return null;
      }
      return "json";
    }
    case "array": {
      // Holes change iteration semantics and are deliberately outside this subset.
      let expecting = true;
      let onlyStrings = true;
      for (const child of node.children().filter(child => child.kind() !== "comment")) {
        if (child.kind() === ",") { if (expecting) return null; expecting = true; continue; }
        if (!child.isNamed()) continue;
        if (child.kind() === "spread_element") {
          const value = named(child);
          const spread = value.length === 1 ? kindOf(value[0]!) : null;
          if (spread !== "strings" && spread !== "data-array") return null;
          if (spread !== "strings") onlyStrings = false;
        } else {
          const item = kindOf(child);
          if (!item || item === "optional-string") return null;
          if (item !== "string") onlyStrings = false;
        }
        expecting = false;
      }
      return onlyStrings ? "strings" : "data-array";
    }
    case "call_expression": {
      const callee = node.field("function");
      if (callee?.kind() !== "member_expression" || callee.field("property")?.kind() !== "property_identifier") return null;
      const receiver = kindOf(callee.field("object"));
      const args = node.field("arguments");
      const values = args ? named(args) : [];
      if (values.some(value => value.kind() === "spread_element")) return null;
      const method = callee.field("property")!.text();
      if (receiver === "string" && method === "split" && values.length === 1 && values[0]!.kind() === "string") return "strings";
      if (receiver !== "strings") return null;
      if (method === "join" && values.length <= 1 && (!values.length || kindOf(values[0]!) === "string")) return "string";
      if (method === "includes" && values.length === 1 && ["string", "optional-string"].includes(kindOf(values[0]!) ?? "")) return "boolean";
      if (method === "filter" && allowBoolean && values.length === 1 && values[0]!.kind() === "identifier" && values[0]!.text() === "Boolean") return "strings";
      if (method === "map" && values.length === 1 && isUnaryTrim(values[0]!)) return "strings";
      return null;
    }
    default: return null;
  }
}

/** `value => value.trim()`, with no defaults, block, async, extra arguments or member indirection. */
function isUnaryTrim(node: SgNode): boolean {
  if (node.kind() !== "arrow_function" || node.children().some(child => child.kind() === "async")) return false;
  const params = node.field("parameters");
  const parameter = node.field("parameter");
  const all = params ? named(params) : parameter ? [parameter] : [];
  if (all.length !== 1) return false;
  const pattern = all[0]!;
  // The TypeScript grammar wraps a parenthesized, untyped parameter.
  const binding = pattern.kind() === "required_parameter" && named(pattern).length === 1
    ? pattern.field("pattern") : pattern;
  if (binding?.kind() !== "identifier") return false;
  const body = node.field("body");
  const call = body?.kind() === "call_expression" ? body : null;
  const callee = call?.field("function");
  const args = call?.field("arguments");
  return !!args && named(args).length === 0 && callee?.kind() === "member_expression" &&
    callee.field("object")?.kind() === "identifier" && callee.field("object")?.text() === binding.text() &&
    callee.field("property")?.kind() === "property_identifier" && callee.field("property")?.text() === "trim";
}
