import type { SgNode } from "codemod/ast-grep";

import { apiOf, strip } from "./bindings.ts";
import { argsOf, findMethodCalls } from "./schemas.ts";

export interface Refinement {
  /** The method call (`.refine(...)`), or the function call (`z.preprocess(...)`, Mini's `z.refine(...)`). */
  node: SgNode;
  kind: "refine" | "superRefine" | "check" | "overwrite" | "transform" | "preprocess";
  /** The schema it refines, transforms or preprocesses into. */
  schemaNode: SgNode | null;
  /** The function it runs. */
  fnNode: SgNode | null;
  /** `refine`'s second argument: a message or a params object. */
  paramsNode: SgNode | null;
  /** True when the function is `async`. */
  async: boolean;
}

const METHODS = ["refine", "superRefine", "check", "overwrite", "transform"];
/** Functions passed to `.check(...)` in Mini, and their kinds. */
const CHECK_FUNCTIONS = ["refine", "superRefine", "overwrite"];

/**
 * Every refinement, transform and preprocess under `node`, in source order:
 * classic methods (`.refine`, `.superRefine`, `.check(fn)`, `.overwrite`,
 * `.transform`), Mini's checks passed to `.check(z.refine(fn), ...)`, and
 * `z.preprocess`/`z.transform`. `.check(z.minLength(5))` is a built-in
 * check, not a refinement.
 */
export function findRefinements(node: SgNode): Refinement[] {
  const out: Refinement[] = [];
  for (const call of findMethodCalls(node, METHODS)) {
    const fnNode = call.argumentNodes[0] ?? null;
    if (call.name === "check") {
      // .check(z.refine(fn), z.overwrite(fn)) in Mini; .check((ctx) => ...) in classic.
      for (const argument of call.argumentNodes) {
        const inner = strip(argument);
        if (isFunction(inner)) {
          out.push({ node: call.node, kind: "check", schemaNode: call.receiverNode, fnNode: inner, paramsNode: null, async: isAsync(inner) });
          continue;
        }
        if (!inner?.is("call_expression")) continue;
        const kind = apiOf(inner.field("function"))?.name;
        if (!kind || !CHECK_FUNCTIONS.includes(kind)) continue;
        const [fn, params] = argsOf(inner);
        out.push({ node: inner, kind: kind as Refinement["kind"], schemaNode: call.receiverNode, fnNode: fn ?? null, paramsNode: kind === "refine" ? params ?? null : null, async: isAsync(fn) });
      }
      continue;
    }
    out.push({
      node: call.node,
      kind: call.name as Refinement["kind"],
      schemaNode: call.receiverNode,
      fnNode,
      paramsNode: call.name === "refine" ? call.argumentNodes[1] ?? null : null,
      async: isAsync(fnNode),
    });
  }
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!/(preprocess|transform)$/.test(callee?.text() ?? "") || callee?.is("member_expression") && strip(callee.field("object"))?.is("call_expression")) continue;
    const name = apiOf(callee)?.name;
    if (name !== "preprocess" && name !== "transform") continue;
    const [fnNode, schemaNode] = argsOf(call);
    out.push({ node: call, kind: name, schemaNode: schemaNode ?? null, fnNode: fnNode ?? null, paramsNode: null, async: isAsync(fnNode) });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function isFunction(node: SgNode | null): boolean {
  return !!node && (node.is("arrow_function") || node.is("function_expression"));
}

function isAsync(fn: SgNode | null | undefined): boolean {
  const node = strip(fn);
  if (!node || !isFunction(node)) return false;
  return node.children().some((child) => child.text() === "async");
}
