import type { SgNode } from "codemod/ast-grep";

import { apiOf, strip } from "./bindings.ts";
import { argsOf, findMethodCalls } from "./schemas.ts";

export interface Refinement {
  /** The `.refine(...)`/`.superRefine(...)`/`.transform(...)` call, or the `z.preprocess(...)` call. */
  node: SgNode;
  kind: "refine" | "superRefine" | "transform" | "preprocess";
  /** The schema it refines, transforms or preprocesses into. */
  schemaNode: SgNode | null;
  /** The function it runs. */
  fnNode: SgNode | null;
  /** `refine`'s second argument: a message, a params object or a function returning one. */
  paramsNode: SgNode | null;
  /** True when the function is `async`. */
  async: boolean;
}

/** Every refinement, transform and preprocess under `node`, in source order. */
export function findRefinements(node: SgNode): Refinement[] {
  const out: Refinement[] = findMethodCalls(node, ["refine", "superRefine", "transform"]).map((call) => ({
    node: call.node,
    kind: call.name as Refinement["kind"],
    schemaNode: call.receiverNode,
    fnNode: call.argumentNodes[0] ?? null,
    paramsNode: call.name === "refine" ? call.argumentNodes[1] ?? null : null,
    async: isAsync(call.argumentNodes[0]),
  }));
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!/preprocess$/.test(callee?.text() ?? "") || apiOf(callee)?.name !== "preprocess") continue;
    const [fnNode, schemaNode] = argsOf(call);
    out.push({ node: call, kind: "preprocess", schemaNode: schemaNode ?? null, fnNode: fnNode ?? null, paramsNode: null, async: isAsync(fnNode) });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function isAsync(fn: SgNode | null | undefined): boolean {
  const node = strip(fn);
  if (!node || !(node.is("arrow_function") || node.is("function_expression"))) return false;
  return node.children().some((child) => child.text() === "async");
}
