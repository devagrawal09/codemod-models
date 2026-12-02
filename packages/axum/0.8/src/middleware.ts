// Middleware built from functions and extractors (`axum::middleware`).
import type { SgNode } from "codemod/ast-grep";
import { MIDDLEWARE } from "./api.ts";
import { apiOf } from "./bindings.ts";
import { handlerOf, type Handler } from "./handlers.ts";
import { argsOf } from "./syntax.ts";

/** A `from_fn(...)`, `from_extractor::<T>()`, `map_request(...)`... call. */
export interface Middleware {
  node: SgNode;
  /** The function called (`axum::middleware::from_fn_with_state`). */
  api: string;
  kind: "fn" | "extractor" | "map_request" | "map_response";
  /** The state argument, for a `_with_state` one. */
  stateNode: SgNode | null;
  /** The function argument (null for `from_extractor`). */
  fnArgNode: SgNode | null;
  /** The function, with its parameters as extractors (the last is `Next` for `from_fn`). */
  handler: Handler | null;
  /** The extractor type, for `from_extractor::<T>()`. */
  extractorTypeNode: SgNode | null;
}

export function findMiddleware(node: SgNode): Middleware[] {
  return node.findAll({ rule: { kind: "call_expression" } }).flatMap((call) => {
    let fn = call.field("function");
    let turbofish: SgNode | null = null;
    if (fn?.is("generic_function")) {
      turbofish = fn.field("type_arguments");
      fn = fn.field("function");
    }
    const api = apiOf(fn);
    const info = api ? MIDDLEWARE[api] : undefined;
    if (!api || !info) return [];
    const args = argsOf(call);
    const stateNode = info.state ? (args[0] ?? null) : null;
    const fnArgNode = info.kind === "extractor" ? null : (args[info.state ? 1 : 0] ?? null);
    return [
      {
        node: call,
        api,
        kind: info.kind,
        stateNode,
        fnArgNode,
        handler: fnArgNode ? handlerOf(fnArgNode) : null,
        extractorTypeNode: info.kind === "extractor" ? (turbofish?.children().find((c) => c.isNamed()) ?? null) : null,
      },
    ];
  });
}
