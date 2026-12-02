// WebSockets (`axum::extract::ws`): upgrades, sockets, messages and closes.
import type { SgNode } from "codemod/ast-grep";
import { apiOf, typeBase } from "./bindings.ts";
import { argsOf, bindingName, methodCall, parameterOf, unwrap } from "./syntax.ts";
import { handlerFnOf } from "./handlers.ts";

/** A `ws.on_upgrade(callback)` call on a `WebSocketUpgrade`. */
export interface Upgrade {
  node: SgNode;
  callbackNode: SgNode;
  /** The callback's function or closure, when the model can reach it. */
  callbackFnNode: SgNode | null;
}

const paramType = (param: SgNode | null) => (param?.is("parameter") ? apiOf(typeBase(param.field("type"))) : null);

export function findUpgrades(node: SgNode): Upgrade[] {
  return node.findAll({ rule: { kind: "call_expression" } }).flatMap((call) => {
    const mc = methodCall(call);
    if (mc?.name !== "on_upgrade" || !mc.args[0]) return [];
    const receiver = unwrap(mc.receiver);
    if (!receiver.is("identifier") || paramType(parameterOf(receiver.text(), receiver)) !== "axum::extract::WebSocketUpgrade") return [];
    return [{ node: call, callbackNode: mc.args[0], callbackFnNode: handlerFnOf(mc.args[0]) }];
  });
}

/** A `WebSocket` binding: a parameter typed `WebSocket`, or an upgrade callback's parameter. */
export interface Socket {
  /** The parameter. */
  node: SgNode;
  name: string;
  mutable: boolean;
  /** The function or closure it is a parameter of. */
  fnNode: SgNode;
}

export function findSockets(node: SgNode): Socket[] {
  const sockets: Socket[] = [];
  const add = (param: SgNode, fn: SgNode) => {
    const pattern = param.is("parameter") ? param.field("pattern") : param;
    const name = bindingName(pattern);
    if (!name) return;
    const mutable = param.children().some((c) => c.is("mutable_specifier")) || /^mut\b/.test(pattern?.text() ?? "");
    sockets.push({ node: param, name, mutable, fnNode: fn });
  };
  for (const fn of node.findAll({ rule: { any: [{ kind: "function_item" }, { kind: "closure_expression" }] } })) {
    for (const param of fn.field("parameters")?.children() ?? []) if (paramType(param) === "axum::extract::ws::WebSocket") add(param, fn);
  }
  for (const upgrade of findUpgrades(node)) {
    const fn = upgrade.callbackFnNode;
    if (!fn?.is("closure_expression")) continue;
    const first = fn.field("parameters")?.children().find((c) => c.isNamed());
    if (first && !first.is("parameter")) add(first, fn);
  }
  return sockets;
}

/** A use of a socket's `.close()`. */
export interface SocketClose {
  node: SgNode;
  socket: Socket;
}

export function findSocketCloses(node: SgNode): SocketClose[] {
  const sockets = findSockets(node.getRoot().root());
  return node.findAll({ rule: { kind: "call_expression" } }).flatMap((call) => {
    const mc = methodCall(call);
    if (mc?.name !== "close" || mc.args.length) return [];
    const receiver = unwrap(mc.receiver);
    if (!receiver.is("identifier")) return [];
    const param = parameterOf(receiver.text(), receiver);
    const socket = param && sockets.find((s) => s.node.range().start.index === param.range().start.index);
    return socket ? [{ node: call, socket }] : [];
  });
}

/** `Message::Text(x)` and the other variants, built or matched. */
export interface MessageUse {
  node: SgNode;
  variant: "Text" | "Binary" | "Ping" | "Pong" | "Close";
  /** Building one, or matching one in a pattern. */
  role: "build" | "match";
  /** The payload argument or sub-pattern. */
  payloadNode: SgNode | null;
}

const VARIANTS = new Set(["Text", "Binary", "Ping", "Pong", "Close"]);

export function findMessageUses(node: SgNode): MessageUse[] {
  return node.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "tuple_struct_pattern" }] } }).flatMap((n) => {
    const path = n.is("call_expression") ? n.field("function") : n.field("type");
    if (!path?.is("scoped_identifier") || apiOf(path.field("path")) !== "axum::extract::ws::Message") return [];
    const variant = path.field("name")!.text();
    if (!VARIANTS.has(variant)) return [];
    const payload = n.is("call_expression") ? (argsOf(n)[0] ?? null) : (n.children().filter((c) => c.isNamed()).slice(1)[0] ?? null);
    return [{ node: n, variant: variant as MessageUse["variant"], role: n.is("call_expression") ? "build" : "match", payloadNode: payload }];
  });
}

/** A `CloseFrame { code, reason }` struct expression. */
export interface CloseFrameUse {
  node: SgNode;
  codeNode: SgNode | null;
  reasonNode: SgNode | null;
}

export function findCloseFrames(node: SgNode): CloseFrameUse[] {
  return node.findAll({ rule: { kind: "struct_expression" } }).flatMap((n) => {
    if (apiOf(n.field("name")) !== "axum::extract::ws::CloseFrame") return [];
    const fields = n.field("body")?.children().filter((c) => c.is("field_initializer") || c.is("shorthand_field_initializer")) ?? [];
    const field = (name: string) => {
      const f = fields.find((c) => (c.is("field_initializer") ? c.field("field")?.text() : c.text()) === name);
      return f ? (f.is("field_initializer") ? f.field("value") : f) : null;
    };
    return [{ node: n, codeNode: field("code"), reasonNode: field("reason") }];
  });
}
