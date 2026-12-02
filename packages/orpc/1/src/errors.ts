import type { SgNode } from "codemod/ast-grep";
import { apiNamed } from "./bindings.ts";
import { chainOf } from "./builders.ts";
import { argumentsOf, propertiesOf, stringValue, unwrap } from "./syntax.ts";

/** An error thrown or built in code: `new ORPCError(code, options)`, or `errors.CODE(options)` from a handler's or middleware's `errors`. */
export interface ThrownError {
  node: SgNode;
  /** `orpc-error` for `new ORPCError`, `defined` for `errors.CODE(...)`. */
  kind: "orpc-error" | "defined";
  /** The code when written as a string or a member name. */
  code: string | null;
  codeNode: SgNode | null;
  optionsNode: SgNode | null;
  /** The `status` option when written as a number. */
  status: number | null;
  message: string | null;
  /** Whether `defined: true` is passed. */
  defined: boolean;
}

/** Every oRPC error built in `node`'s subtree. */
export function findErrors(node: SgNode): ThrownError[] {
  const out: ThrownError[] = [];
  for (const expr of node.findAll({ rule: { kind: "new_expression" } })) {
    if (!apiNamed(expr.field("constructor"), "ORPCError")) continue;
    const [code, options] = argumentsOf(expr);
    out.push(record(expr, "orpc-error", code ?? null, stringValue(code), options ?? null));
  }
  for (const call of node.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "member_expression" } } })) {
    const member = call.field("function")!;
    const object = member.field("object");
    const property = member.field("property");
    if (object?.kind() !== "identifier" || !property || !isErrorsParam(object)) continue;
    out.push(record(call, "defined", property, property.text(), argumentsOf(call)[0] ?? null));
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function record(node: SgNode, kind: ThrownError["kind"], codeNode: SgNode | null, code: string | null, options: SgNode | null): ThrownError {
  const object = options ? unwrap(options) : null;
  const props = propertiesOf(object);
  const status = props.find((p) => p.key === "status")?.value;
  return {
    node,
    kind,
    code,
    codeNode,
    optionsNode: object,
    status: status?.kind() === "number" ? Number(status.text()) : null,
    message: stringValue(props.find((p) => p.key === "message")?.value ?? null),
    defined: props.find((p) => p.key === "defined")?.value.text() === "true",
  };
}

/** Whether an identifier is `errors` destructured from the options of a function passed to `.handler` or `.middleware` (or `.use`). */
function isErrorsParam(id: SgNode): boolean {
  for (const fn of id.ancestors()) {
    const kind = fn.kind();
    if (kind !== "arrow_function" && kind !== "function_expression" && kind !== "function_declaration") continue;
    const first = fn.field("parameters")?.children().find((c) => c.isNamed());
    const pattern = first?.field("pattern") ?? first;
    if (pattern?.kind() !== "object_pattern") continue;
    const binds = pattern.children().some((c) =>
      (c.kind() === "shorthand_property_identifier_pattern" && c.text() === id.text()) ||
      (c.kind() === "pair_pattern" && c.field("key")?.text() === "errors" && c.field("value")?.text() === id.text()));
    if (!binds) continue;
    const call = fn.parent()?.parent();
    const method = call?.kind() === "call_expression" ? call.field("function")?.field("property")?.text() : null;
    return !!method && ["handler", "middleware", "use"].includes(method) && !!chainOf(call!.field("function")!.field("object"));
  }
  return false;
}

/** One code in a `.errors({ ... })` map. */
export interface ErrorDefinition {
  node: SgNode;
  code: string;
  codeNode: SgNode;
  /** The definition object (`{ status, message, data }`). */
  valueNode: SgNode;
  status: number | null;
  message: string | null;
  dataNode: SgNode | null;
}

/** Every code defined with `.errors({ ... })` on a builder in `node`'s subtree. */
export function findErrorDefinitions(node: SgNode): ErrorDefinition[] {
  const out: ErrorDefinition[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "member_expression", has: { field: "property", regex: "^errors$" } } } })) {
    if (!chainOf(call)) continue;
    const map = argumentsOf(call)[0];
    for (const p of propertiesOf(map ? unwrap(map) : null)) {
      const value = unwrap(p.value);
      const props = propertiesOf(value);
      const status = props.find((q) => q.key === "status")?.value;
      out.push({
        node: p.node,
        code: p.key,
        codeNode: p.node.field("key") ?? p.node,
        valueNode: value,
        status: status?.kind() === "number" ? Number(status.text()) : null,
        message: stringValue(props.find((q) => q.key === "message")?.value ?? null),
        dataNode: props.find((q) => q.key === "data")?.value ?? null,
      });
    }
  }
  return out;
}
