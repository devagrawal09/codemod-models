// Test doubles (stubs, spies, fakes, mocks, replacements), sandboxes, the
// behaviors chained on a double, its later uses, and which restore calls
// restore it.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, stringValue, unwrap } from "./ast.ts";
import { bindingKey } from "./bindings.ts";

export type DoubleKind = "stub" | "spy" | "fake" | "mock" | "replace" | "stubInstance";

/** Calls on Sinon or a sandbox that create a double, and its kind. */
export const CREATORS: Record<string, DoubleKind> = {
  stub: "stub", spy: "spy", fake: "fake", mock: "mock", replace: "replace", replaceGetter: "replace", replaceSetter: "replace", createStubInstance: "stubInstance",
};
/** `sinon.fake.returns(1)`: a fake made with its behavior. */
export const FAKE_CREATORS = new Set(["returns", "resolves", "rejects", "throws", "yields", "yieldsAsync"]);
export const BEHAVIORS = new Set([
  "returns", "returnsArg", "returnsThis", "resolves", "resolvesArg", "resolvesThis", "rejects", "throws", "throwsArg", "callsFake", "callThrough",
  "callsArg", "callsArgOn", "callsArgWith", "callsArgOnWith", "callsArgAsync", "callsArgWithAsync", "yields", "yieldsRight", "yieldsOn", "yieldsTo",
  "yieldsToOn", "yieldsAsync", "yieldsOnAsync", "yieldsToAsync", "withArgs", "onCall", "onFirstCall", "onSecondCall", "onThirdCall", "usingPromise",
  "get", "set", "value", "callsThrough", "named", "expects", "once", "twice", "thrice", "never", "atLeast", "atMost", "exactly",
]);
export const HISTORY = new Set([
  "called", "calledOnce", "calledTwice", "calledThrice", "notCalled", "callCount", "calledWith", "calledWithExactly", "calledOnceWith",
  "calledOnceWithExactly", "calledWithMatch", "calledOnceWithMatch", "alwaysCalledWith", "alwaysCalledWithExactly", "alwaysCalledWithMatch",
  "neverCalledWith", "neverCalledWithMatch", "calledOn", "alwaysCalledOn", "calledWithNew", "alwaysCalledWithNew", "calledBefore", "calledAfter",
  "calledImmediatelyBefore", "calledImmediatelyAfter", "threw", "alwaysThrew", "returned", "alwaysReturned", "args", "firstCall", "secondCall",
  "thirdCall", "lastCall", "getCall", "getCalls", "thisValues", "returnValues", "exceptions", "printf", "lastArg", "firstArg", "callArg", "callArgWith",
  "yield", "invokeCallback", "verify",
]);
export const RESETS = new Set(["reset", "resetHistory", "resetBehavior"]);
export const RESTORES = new Set(["restore", "verifyAndRestore"]);

/** A sandbox: `sinon.createSandbox()`. Index -1 stands for the default sandbox (`sinon` itself and its named exports). */
export interface Sandbox {
  node: SgNode;
  /** The identifier it is stored in (`const sb = ...` or `sb = ...`); null when it isn't stored. */
  binding: SgNode | null;
  index: number;
}

export interface Behavior {
  method: string;
  /** The call: `.returns(1)`. */
  node: SgNode;
  args: SgNode[];
}

export interface Double {
  kind: DoubleKind;
  /** The creating call: `sinon.stub(obj, "m")`, `sandbox.spy()`, `sinon.fake.returns(1)`. */
  node: SgNode;
  /** The callee as written. */
  api: string;
  /** The sandbox it belongs to, by index into `findSandboxes`; -1 for the default sandbox. */
  sandbox: number;
  /** The object whose method it replaces (`obj` in `stub(obj, "m")`); null for an anonymous double. */
  target: SgNode | null;
  /** The method or property it replaces, when it is a string literal. */
  property: string | null;
  propertyNode: SgNode | null;
  /** `stub(obj)`: every method of the object. */
  wholeObject: boolean;
  /** Calls chained right on the creation: `.returns(1)`, `.withArgs(2).resolves(3)`. */
  behaviors: Behavior[];
  /** The whole expression, behaviors included. */
  expression: SgNode;
  /** The identifier it is stored in; null when it isn't stored in a plain identifier. */
  binding: SgNode | null;
  /** `const`, `let`, `var`, `assign` (`x = ...`), `member` (`this.x = ...`), or null when it isn't stored. */
  bindingKind: "const" | "let" | "var" | "assign" | "member" | null;
  /** It replaces something on an object, so it should be restored. */
  needsRestore: boolean;
  index: number;
}

export type UseCategory = "call" | "behavior" | "history" | "assertion" | "restore" | "reset" | "other";

/** A later reference to a stored double. */
export interface DoubleUse {
  node: SgNode;
  /** The member read: `returns`, `calledOnce`, `restore`. */
  method: string | null;
  call: SgNode | null;
  category: UseCategory;
}

export interface Restore {
  /** The call (`stub.restore()`, `sandbox.restore()`, `sinon.restore()`, `obj.method.restore()`), or the restore passed as a callback (`afterEach(sinon.restore)`). */
  node: SgNode;
  method: "restore" | "verifyAndRestore";
  /** `double` (one double), `sandbox` (a created sandbox's), `default` (the default sandbox's). */
  kind: "double" | "sandbox" | "default";
  /** The double restored (kind `double`), by index. */
  double: number | null;
  /** The sandbox restored (kinds `sandbox` and `default`, -1 for the default). */
  sandbox: number | null;
}

export interface Resolver {
  exportOf(id: SgNode): string | null;
}

function same(a: SgNode | null | undefined, b: SgNode | null | undefined): boolean {
  return !!a && !!b && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
}

/** The identifier a value is stored in, and how. */
function storeOf(expression: SgNode): { binding: SgNode | null; kind: Double["bindingKind"] } {
  let current = expression;
  while (current.parent()?.kind() === "parenthesized_expression") current = current.parent()!;
  const parent = current.parent();
  if (parent?.kind() === "variable_declarator" && same(parent.field("value"), current)) {
    const name = parent.field("name");
    const keyword = parent.parent()?.children().find((c) => ["const", "let", "var"].includes(c.kind()))?.kind() as "const" | "let" | "var" | undefined;
    return name?.kind() === "identifier" ? { binding: name, kind: keyword ?? "var" } : { binding: null, kind: null };
  }
  if (parent?.kind() === "assignment_expression" && same(parent.field("right"), current)) {
    const left = parent.field("left");
    if (left?.kind() === "identifier") return { binding: left, kind: "assign" };
    if (left?.kind() === "member_expression") return { binding: null, kind: "member" };
  }
  return { binding: null, kind: null };
}

/** `member.property(...)` going outwards from `node`: each called member. */
function chainedCalls(node: SgNode): { calls: Behavior[]; end: SgNode } {
  const calls: Behavior[] = [];
  let current = node;
  for (;;) {
    const member = current.parent();
    if (member?.kind() !== "member_expression" || !same(member.field("object"), current)) break;
    const call = member.parent();
    if (call?.kind() !== "call_expression" || !same(call.field("function"), member)) break;
    const method = member.field("property")?.text() ?? "";
    if (!BEHAVIORS.has(method)) break;
    calls.push({ method, node: call, args: callArgs(call) });
    current = call;
  }
  return { calls, end: current };
}

/** The sandbox a callee's object is: -1 for Sinon itself, an index for a created sandbox, null otherwise. */
function sandboxOf(object: SgNode | null, r: Resolver, sandboxes: Sandbox[]): number | null {
  const o = unwrap(object);
  if (o?.kind() !== "identifier") return null;
  if (r.exportOf(o) === "sinon") return -1;
  const key = bindingKey(o);
  return sandboxes.find((s) => s.binding && bindingKey(s.binding) === key)?.index ?? null;
}

export function findSandboxesIn(root: SgNode, r: Resolver): Sandbox[] {
  const out: Sandbox[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = unwrap(call.field("function"));
    const created =
      (fn?.kind() === "identifier" && r.exportOf(fn) === "createSandbox") ||
      (fn?.kind() === "member_expression" && fn.field("property")?.text() === "createSandbox" && unwrap(fn.field("object"))?.kind() === "identifier" && r.exportOf(unwrap(fn.field("object"))!) === "sinon");
    if (!created) continue;
    out.push({ node: call, binding: storeOf(call).binding, index: out.length });
  }
  return out;
}

export function findDoublesIn(root: SgNode, r: Resolver, sandboxes: Sandbox[]): Double[] {
  const out: Double[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = unwrap(call.field("function"));
    let kind: DoubleKind | null = null;
    let sandbox: number | null = null;
    const behaviors: Behavior[] = [];
    if (fn?.kind() === "identifier") {
      const name = r.exportOf(fn);
      if (name && CREATORS[name]) {
        kind = CREATORS[name];
        sandbox = -1;
      }
    } else if (fn?.kind() === "member_expression") {
      const method = fn.field("property")?.text() ?? "";
      const object = unwrap(fn.field("object"));
      if (CREATORS[method]) {
        sandbox = sandboxOf(object, r, sandboxes);
        if (sandbox !== null) kind = CREATORS[method];
      } else if (FAKE_CREATORS.has(method) && object) {
        // sinon.fake.returns(1), fake.returns(1)
        const isFake = (object.kind() === "identifier" && r.exportOf(object) === "fake") ||
          (object.kind() === "member_expression" && object.field("property")?.text() === "fake" && sandboxOf(object.field("object"), r, sandboxes) !== null);
        if (isFake) {
          kind = "fake";
          sandbox = object.kind() === "identifier" ? -1 : sandboxOf(object.field("object"), r, sandboxes);
          behaviors.push({ method, node: call, args: callArgs(call) });
        }
      }
    }
    if (!kind || sandbox === null) continue;
    const args = callArgs(call);
    const targeted = kind === "stub" || kind === "spy" || kind === "replace";
    const target = (targeted || kind === "mock") && args[0] ? args[0] : null;
    const propertyNode = targeted && args[1] ? args[1] : null;
    const chained = chainedCalls(call);
    behaviors.push(...chained.calls);
    const store = storeOf(chained.end);
    out.push({
      kind,
      node: call,
      api: call.field("function")!.text(),
      sandbox,
      target,
      property: stringValue(propertyNode),
      propertyNode,
      wholeObject: (kind === "stub" || kind === "spy") && args.length === 1,
      behaviors,
      expression: chained.end,
      binding: store.binding,
      bindingKind: store.kind,
      needsRestore: !!target && kind !== "fake" && kind !== "stubInstance",
      index: out.length,
    });
  }
  return out;
}

/** Every later reference to a double's binding. */
export function usesOf(double: Double, root: SgNode, r: Resolver): DoubleUse[] {
  if (!double.binding) return [];
  const key = bindingKey(double.binding);
  const out: DoubleUse[] = [];
  for (const id of root.findAll({ rule: { kind: "identifier", regex: `^${double.binding.text().replace(/\$/g, "\\$")}$` } })) {
    if (same(id, double.binding) || bindingKey(id) !== key) continue;
    const parent = id.parent();
    if (parent?.kind() === "call_expression" && same(parent.field("function"), id)) {
      out.push({ node: id, method: null, call: parent, category: "call" });
      continue;
    }
    if (parent?.kind() === "member_expression" && same(parent.field("object"), id)) {
      const method = parent.field("property")?.text() ?? null;
      const outer = parent.parent();
      const call = outer?.kind() === "call_expression" && same(outer.field("function"), parent) ? outer : null;
      const category: UseCategory = !method ? "other" : RESTORES.has(method) ? "restore" : RESETS.has(method) ? "reset" : BEHAVIORS.has(method) ? "behavior" : HISTORY.has(method) ? "history" : method === "call" || method === "apply" ? "call" : "other";
      out.push({ node: id, method, call, category });
      continue;
    }
    // sinon.assert.calledOnce(stub)
    const args = parent?.kind() === "arguments" ? parent : null;
    const call = args?.parent();
    const callee = unwrap(call?.field("function"));
    const assertion = callee?.kind() === "member_expression" && unwrap(callee.field("object"))?.kind() === "member_expression" &&
      unwrap(callee.field("object"))!.field("property")?.text() === "assert" && unwrap(unwrap(callee.field("object"))!.field("object"))?.kind() === "identifier" &&
      r.exportOf(unwrap(unwrap(callee.field("object"))!.field("object"))!) === "sinon";
    const named = callee?.kind() === "member_expression" && unwrap(callee.field("object"))?.kind() === "identifier" && r.exportOf(unwrap(callee.field("object"))!) === "assert";
    out.push({ node: id, method: null, call: call ?? null, category: assertion || named ? "assertion" : "other" });
  }
  return out;
}

export function findRestoresIn(root: SgNode, r: Resolver, sandboxes: Sandbox[], doubles: Double[]): Restore[] {
  const out: Restore[] = [];
  // Calls, and restores passed as callbacks: afterEach(sinon.restore), afterEach(restore).
  const passed = root
    .findAll({ rule: { any: [{ kind: "identifier", regex: "^(restore|verifyAndRestore)$" }, { kind: "member_expression", has: { field: "property", regex: "^(restore|verifyAndRestore)$" } }] } })
    .filter((n) => n.parent()?.kind() === "arguments" && (n.kind() === "member_expression" || r.exportOf(n)));
  for (const call of [...root.findAll({ rule: { kind: "call_expression" } }), ...passed]) {
    const fn = call.kind() === "call_expression" ? unwrap(call.field("function")) : call;
    let method: string | null = null;
    let object: SgNode | null = null;
    if (fn?.kind() === "identifier") {
      const name = r.exportOf(fn);
      if (name && RESTORES.has(name)) out.push({ node: call, method: name as Restore["method"], kind: "default", double: null, sandbox: -1 });
      continue;
    }
    if (fn?.kind() !== "member_expression") continue;
    method = fn.field("property")?.text() ?? null;
    if (!method || !RESTORES.has(method)) continue;
    object = unwrap(fn.field("object"));
    if (!object) continue;
    const m = method as Restore["method"];
    const sandbox = sandboxOf(object, r, sandboxes);
    if (sandbox !== null) {
      out.push({ node: call, method: m, kind: sandbox === -1 ? "default" : "sandbox", double: null, sandbox });
      continue;
    }
    if (object.kind() === "identifier") {
      const key = bindingKey(object);
      const d = doubles.find((x) => x.binding && x.binding.text() === object!.text() && bindingKey(x.binding) === key);
      if (d) out.push({ node: call, method: m, kind: "double", double: d.index, sandbox: null });
      continue;
    }
    // obj.method.restore(): the double that replaced obj.method
    if (object.kind() === "member_expression") {
      const text = object.text().replace(/\s+/g, "");
      const d = doubles.find((x) => x.target && x.property && `${x.target.text().replace(/\s+/g, "")}.${x.property}` === text);
      if (d) out.push({ node: call, method: m, kind: "double", double: d.index, sandbox: null });
    }
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** The restore calls that restore a double: its own, its sandbox's, or the default sandbox's. */
export function restoresOf(double: Double, restores: Restore[]): Restore[] {
  return restores.filter((r) => (r.kind === "double" && r.double === double.index) || ((r.kind === "sandbox" || r.kind === "default") && r.sandbox === double.sandbox));
}
