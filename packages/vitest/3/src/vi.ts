// `vi` (and its `vitest` alias): mocks, spies, module mocks, hoisting and timers.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, FUNCTION_KINDS, named, objectEntries, returnedExpression, stringValue, topLevel, tryStatic, unwrap, type Static } from "./ast.ts";
import { definitionOf } from "./bindings.ts";

export const MOCK_FUNCTIONS = new Set(["fn", "spyOn", "mocked", "isMockFunction", "clearAllMocks", "resetAllMocks", "restoreAllMocks", "mockObject"]);
export const MODULE_METHODS = new Set(["mock", "doMock", "unmock", "doUnmock", "importActual", "importMock", "resetModules", "dynamicImportSettled", "hoisted"]);
export const TIMER_METHODS = new Set([
  "useFakeTimers", "useRealTimers", "isFakeTimers", "advanceTimersByTime", "advanceTimersByTimeAsync", "advanceTimersToNextTimer",
  "advanceTimersToNextTimerAsync", "advanceTimersToNextFrame", "runAllTimers", "runAllTimersAsync", "runOnlyPendingTimers",
  "runOnlyPendingTimersAsync", "runAllTicks", "clearAllTimers", "getTimerCount", "setSystemTime", "getMockedSystemTime",
  "getRealSystemTime",
]);
export const GLOBAL_METHODS = new Set(["stubGlobal", "unstubAllGlobals", "stubEnv", "unstubAllEnvs", "waitFor", "waitUntil", "setConfig", "resetConfig"]);

export type ViCategory = "mock-function" | "module" | "timers" | "globals" | "other";

/** One reference to `vi`. */
export interface ViUse {
  /** The `vi` identifier. */
  node: SgNode;
  /** `vi.fn` as written. Null when `vi` is used whole (`const v = vi`). */
  member: SgNode | null;
  method: string | null;
  /** The call `vi.fn(...)`; null when the member isn't called (`vi.fn` passed along). */
  call: SgNode | null;
  args: SgNode[];
  category: ViCategory;
}

export function categoryOf(method: string | null): ViCategory {
  if (!method) return "other";
  if (MOCK_FUNCTIONS.has(method)) return "mock-function";
  if (MODULE_METHODS.has(method)) return "module";
  if (TIMER_METHODS.has(method)) return "timers";
  if (GLOBAL_METHODS.has(method)) return "globals";
  return "other";
}

/**
 * Every reference to `vi` in `root`'s subtree. `names` are the local names
 * it may go by (`vi`, `vitest`, aliases); `isVi` decides which identifiers
 * with those names are Vitest's.
 */
export function findViUsesIn(root: SgNode, names: string[], isVi: (identifier: SgNode) => boolean): ViUse[] {
  const out: ViUse[] = [];
  const escaped = names.map((n) => n.replace(/[$]/g, "\\$"));
  for (const id of root.findAll({ rule: { kind: "identifier", regex: `^(${escaped.join("|")})$` } })) {
    const parent = id.parent();
    if (parent?.kind() === "import_specifier") continue;
    if (!isVi(id)) continue;
    let member: SgNode | null = null;
    let method: string | null = null;
    let call: SgNode | null = null;
    if (parent?.kind() === "member_expression" && parent.field("object")?.range().start.index === id.range().start.index && !parent.children().some((c) => c.kind() === "optional_chain")) {
      member = parent;
      method = parent.field("property")?.text() ?? null;
      const outer = parent.parent();
      if (outer?.kind() === "call_expression" && outer.field("function")?.range().start.index === parent.range().start.index) call = outer;
    }
    out.push({ node: id, member, method, call, args: call ? callArgs(call) : [], category: categoryOf(method) });
  }
  return out;
}

/** One named export a module mock's factory supplies. */
export interface FactoryExport {
  name: string;
  keyNode: SgNode;
  value: SgNode;
  /** The value when it is a literal. */
  staticValue: Static | undefined;
}

/** `vi.mock`, `vi.doMock`, `vi.unmock`, `vi.doUnmock`. */
export interface ModuleMock {
  node: SgNode;
  method: "mock" | "doMock" | "unmock" | "doUnmock";
  /** The module specifier as written, when it is a string literal. */
  module: string | null;
  moduleNode: SgNode | null;
  /** The factory function. */
  factory: SgNode | null;
  /** The factory's first parameter (`importOriginal`), when it takes one. */
  importOriginal: SgNode | null;
  /** An options object instead of a factory (`{ spy: true }`). */
  optionsNode: SgNode | null;
  /** A statement of its own at the top level of the file: where `vi.mock` is hoisted from. */
  topLevel: boolean;
  /** The object the factory returns, when it returns one directly. */
  returned: SgNode | null;
  /** That object's exports; null when it has spreads, computed keys, shorthands or methods. */
  exports: FactoryExport[] | null;
  /** Identifiers the factory reads that are declared outside it (hoisting hazards, `vi.hoisted` results aside). */
  captures: SgNode[];
}

export function readModuleMock(use: ViUse): ModuleMock | null {
  if (!use.call || !["mock", "doMock", "unmock", "doUnmock"].includes(use.method ?? "")) return null;
  const args = use.args;
  const second = unwrap(args[1]);
  const factory = second && FUNCTION_KINDS.has(second.kind()) ? second : null;
  const statement = use.call.parent();
  const top = statement?.kind() === "expression_statement" && statement.parent()?.kind() === "program";
  const returned = factory ? returnedExpression(factory) : null;
  const entries = returned?.kind() === "object" ? objectEntries(returned) : null;
  return {
    node: use.call,
    method: use.method as ModuleMock["method"],
    module: stringValue(args[0]),
    moduleNode: args[0] ?? null,
    factory,
    importOriginal: factory ? (factory.field("parameter") ?? named(factory.field("parameters"))[0] ?? null) : null,
    optionsNode: !factory && second ? second : null,
    topLevel: top,
    returned: returned?.kind() === "object" ? returned : null,
    exports: entries ? entries.map((e) => ({ name: e.key, keyNode: e.keyNode, value: e.value, staticValue: tryStatic(e.value) })) : null,
    captures: factory ? capturesOf(factory) : [],
  };
}

/** Identifiers in `fn` declared outside it. */
export function capturesOf(fn: SgNode): SgNode[] {
  const out: SgNode[] = [];
  for (const id of fn.findAll({ rule: { kind: "identifier" } })) {
    const declaration = definitionOf(id);
    if (!declaration) continue;
    const at = declaration.range().start.index;
    if (at >= fn.range().start.index && at < fn.range().end.index) continue;
    out.push(id);
  }
  return out;
}

/** `const x = vi.hoisted(() => ...)` */
export interface Hoisted {
  node: SgNode;
  /** The declared name, when it is assigned to one. */
  name: string | null;
  factory: SgNode | null;
}

export function readHoisted(use: ViUse): Hoisted | null {
  if (!use.call || use.method !== "hoisted") return null;
  const declarator = use.call.parent()?.kind() === "variable_declarator" ? use.call.parent() : null;
  const name = declarator?.field("name");
  return { node: use.call, name: name?.kind() === "identifier" ? name.text() : null, factory: unwrap(use.args[0]) };
}

/** `vi.useFakeTimers(...)` and the other timer calls. */
export interface TimerCall {
  node: SgNode;
  method: string;
  optionsNode: SgNode | null;
  /** `useFakeTimers` options when they are literal. */
  options: Static | undefined;
}

export function readTimerCall(use: ViUse): TimerCall | null {
  if (!use.call || use.category !== "timers") return null;
  const optionsNode = use.method === "useFakeTimers" ? (use.args[0] ?? null) : null;
  return { node: use.call, method: use.method!, optionsNode, options: optionsNode ? tryStatic(optionsNode) : undefined };
}

/** Whether a statement is top-level in its file. */
export function isTopLevel(node: SgNode): boolean {
  return topLevel(node).some((s) => s.range().start.index === node.range().start.index);
}
