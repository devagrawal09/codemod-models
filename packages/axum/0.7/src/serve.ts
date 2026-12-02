// Serving: `axum::serve(listener, app)` and what is chained on it.
import type { SgNode } from "codemod/ast-grep";
import { apiOf } from "./bindings.ts";
import { argsOf, callOn, unwrap } from "./syntax.ts";

/** An `axum::serve(listener, app)` call. */
export interface Serve {
  node: SgNode;
  listenerNode: SgNode;
  /** The app argument as written (`app`, `app.into_make_service()`...). */
  appNode: SgNode;
  /** The `.into_make_service*()` call on the app argument, if any. */
  makeServiceNode: SgNode | null;
  /** `.with_graceful_shutdown(signal)` chained on it. */
  gracefulNode: SgNode | null;
  /** `.tcp_nodelay(..)` chained on it. */
  nodelayNode: SgNode | null;
  /** The outermost expression of the chain (what is awaited). */
  chainNode: SgNode;
}

export function findServes(node: SgNode): Serve[] {
  return node.findAll({ rule: { kind: "call_expression" } }).flatMap((call) => {
    if (apiOf(call.field("function")) !== "axum::serve") return [];
    const [listenerNode, appNode] = argsOf(call);
    if (!listenerNode || !appNode) return [];
    let chainNode = call;
    let gracefulNode: SgNode | null = null;
    let nodelayNode: SgNode | null = null;
    for (let next = callOn(chainNode); next; next = callOn(chainNode)) {
      if (next.name === "with_graceful_shutdown") gracefulNode = next.call;
      else if (next.name === "tcp_nodelay") nodelayNode = next.call;
      else if (next.name !== "into_future") break;
      chainNode = next.call;
    }
    const app = unwrap(appNode);
    const make = app.is("call_expression") && /^into_make_service/.test(app.field("function")?.field("field")?.text() ?? "") ? app : null;
    return [{ node: call, listenerNode, appNode, makeServiceNode: make, gracefulNode, nodelayNode, chainNode }];
  });
}
