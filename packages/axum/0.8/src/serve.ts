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
    for (let next = callOn(chainNode); next; next = callOn(chainNode)) {
      if (next.name === "with_graceful_shutdown") gracefulNode = next.call;
      else if (next.name !== "into_future") break;
      chainNode = next.call;
    }
    const app = unwrap(appNode);
    const make = app.is("call_expression") && /^into_make_service/.test(app.field("function")?.field("field")?.text() ?? "") ? app : null;
    return [{ node: call, listenerNode, appNode, makeServiceNode: make, gracefulNode, chainNode }];
  });
}

/** A `listener.tap_io(|tcp| ...)` call (`axum::serve::ListenerExt`). */
export interface TapIo {
  node: SgNode;
  listenerNode: SgNode;
  callbackNode: SgNode;
}

/** `tap_io` calls in a file that imports `ListenerExt` (the trait has to be in scope for the call to compile). */
export function findTapIos(node: SgNode): TapIo[] {
  const root = node.getRoot().root();
  const imported = root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "type_identifier" }], inside: { kind: "use_declaration", stopBy: "end" } } }).some((n) => apiOf(n) === "axum::serve::ListenerExt" || n.text() === "ListenerExt");
  if (!imported) return [];
  return node.findAll({ rule: { kind: "call_expression" } }).flatMap((call) => {
    const f = call.field("function");
    if (!f?.is("field_expression") || f.field("field")?.text() !== "tap_io") return [];
    const [callbackNode] = argsOf(call);
    return callbackNode ? [{ node: call, listenerNode: f.field("value")!, callbackNode }] : [];
  });
}
