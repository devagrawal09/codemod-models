// The `jest` object: mock functions, module mocks, timers and mock state.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, FUNCTION_KINDS, named, objectEntries, returnedExpression, stringValue, tryStatic, unwrap, type Static } from "./ast.ts";
import { definitionOf } from "./bindings.ts";

export const MOCK_FUNCTIONS = new Set(["fn", "spyOn", "mocked", "isMockFunction", "replaceProperty"]);
export const MOCK_STATE = new Set(["clearAllMocks", "resetAllMocks", "restoreAllMocks"]);
export const MODULE_METHODS = new Set([
  "mock", "unmock", "doMock", "dontMock", "setMock", "requireActual", "requireMock", "createMockFromModule", "genMockFromModule",
  "enableAutomock", "disableAutomock", "resetModules", "isolateModules", "isolateModulesAsync", "deepUnmock",
]);
export const TIMER_METHODS = new Set([
  "useFakeTimers", "useRealTimers", "isFakeTimers", "advanceTimersByTime", "advanceTimersByTimeAsync", "advanceTimersToNextTimer",
  "advanceTimersToNextTimerAsync", "advanceTimersToNextFrame", "runAllTimers", "runAllTimersAsync", "runOnlyPendingTimers",
  "runOnlyPendingTimersAsync", "runAllTicks", "runAllImmediates", "clearAllTimers", "getTimerCount", "setSystemTime", "getRealSystemTime", "now",
]);
export const MISC_METHODS = new Set(["setTimeout", "retryTimes", "getSeed", "isEnvironmentTornDown"]);

export type JestCategory = "mock-function" | "mock-state" | "module" | "timers" | "misc" | "unknown";

/** One reference to `jest`. */
export interface JestUse {
  /** The `jest` identifier. */
  node: SgNode;
  /** `jest.fn` as written; null when `jest` is used whole (`const j = jest`, `jest.Mock` as a type). */
  member: SgNode | null;
  method: string | null;
  /** The call `jest.fn(...)`; null when the member isn't called. */
  call: SgNode | null;
  args: SgNode[];
  category: JestCategory;
  /** `jest` in a type (`jest.Mock<T>`, `jest.SpyInstance`): the `@types/jest` namespace. */
  inType: boolean;
}

export function categoryOf(method: string | null): JestCategory {
  if (!method) return "unknown";
  if (MOCK_FUNCTIONS.has(method)) return "mock-function";
  if (MOCK_STATE.has(method)) return "mock-state";
  if (MODULE_METHODS.has(method)) return "module";
  if (TIMER_METHODS.has(method)) return "timers";
  if (MISC_METHODS.has(method)) return "misc";
  return "unknown";
}

/**
 * Every reference to `jest` in `root`'s subtree. `names` are the local
 * names it may go by; `isJest` decides which identifiers are Jest's.
 */
export function findJestUsesIn(root: SgNode, names: string[], isJest: (identifier: SgNode) => boolean): JestUse[] {
  const out: JestUse[] = [];
  const escaped = names.map((n) => n.replace(/[$]/g, "\\$"));
  for (const id of root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "type_identifier" }], regex: `^(${escaped.join("|")})$` } })) {
    const parent = id.parent();
    if (parent?.kind() === "import_specifier") continue;
    const inType = parent?.kind() === "nested_type_identifier" || !!id.ancestors().find((a) => a.kind() === "type_annotation" || a.kind() === "type_arguments");
    if (!inType && !isJest(id)) continue;
    // The semantic provider resolves a namespace in a type to the declaration it annotates; ask the file instead.
    if (inType && declaresName(id.getRoot().root(), id.text())) continue;
    let member: SgNode | null = null;
    let method: string | null = null;
    let call: SgNode | null = null;
    if (parent?.kind() === "member_expression" && parent.field("object")?.range().start.index === id.range().start.index && !parent.children().some((c) => c.kind() === "optional_chain")) {
      member = parent;
      method = parent.field("property")?.text() ?? null;
      const outer = parent.parent();
      if (outer?.kind() === "call_expression" && outer.field("function")?.range().start.index === parent.range().start.index && !outer.children().some((c) => c.kind() === "optional_chain")) call = outer;
    }
    out.push({ node: id, member, method, call, args: call ? callArgs(call) : [], category: categoryOf(method), inType });
  }
  return out;
}

/** Whether the file declares `name` itself: a variable, function, class, namespace or a non-`@jest/globals` import. */
function declaresName(root: SgNode, name: string): boolean {
  for (const n of root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "type_identifier" }], regex: `^${name}$` } })) {
    const parent = n.parent();
    const kind = parent?.kind() ?? "";
    if (["variable_declarator", "function_declaration", "class_declaration", "internal_module", "module", "required_parameter", "optional_parameter"].includes(kind) && parent!.field("name")?.range().start.index === n.range().start.index) return true;
    if (kind === "required_parameter" && parent!.field("pattern")?.range().start.index === n.range().start.index) return true;
    if (kind === "import_specifier" || kind === "import_clause" || kind === "namespace_import") {
      const statement = n.ancestors().find((a) => a.kind() === "import_statement");
      if (stringValue(statement?.field("source")) !== "@jest/globals") return true;
    }
  }
  return false;
}

/** One named export a module mock's factory supplies. */
export interface FactoryExport {
  name: string;
  keyNode: SgNode;
  value: SgNode;
  /** The value when it is a literal. */
  staticValue: Static | undefined;
}

/** `jest.mock`, `jest.doMock`, `jest.unmock`, `jest.dontMock`, `jest.setMock`. */
export interface ModuleMock {
  node: SgNode;
  method: "mock" | "doMock" | "unmock" | "dontMock" | "setMock" | "deepUnmock";
  /** The module specifier, when it is a string literal. */
  module: string | null;
  moduleNode: SgNode | null;
  /** The factory function (`jest.mock(m, factory)`), or the value of `setMock`. */
  factory: SgNode | null;
  /** The third argument: `{ virtual: true }`. */
  optionsNode: SgNode | null;
  virtual: boolean;
  /** A statement of its own at the top level of the file (babel-jest hoists these above the imports). */
  topLevel: boolean;
  /** The object the factory returns, when it returns one directly. */
  returned: SgNode | null;
  /** That object's exports; null when it has spreads, computed keys, shorthands or methods. */
  exports: FactoryExport[] | null;
  /** `__esModule: true` among the exports: the factory says it is an ES module. */
  esModule: boolean;
  /** `jest.requireActual(...)` calls in the factory. */
  requireActuals: SgNode[];
  /** Identifiers the factory reads that are declared outside it. */
  captures: SgNode[];
  /** Captures babel-jest refuses: not prefixed `mock` (case-insensitive) and not a known global. */
  illegalCaptures: SgNode[];
}

export function readModuleMock(use: JestUse, all: JestUse[]): ModuleMock | null {
  if (!use.call || !["mock", "doMock", "unmock", "dontMock", "setMock", "deepUnmock"].includes(use.method ?? "")) return null;
  const args = use.args;
  const second = unwrap(args[1]);
  const factory = use.method === "setMock" ? (second ?? null) : second && FUNCTION_KINDS.has(second.kind()) ? second : null;
  const statement = use.call.parent();
  const top = statement?.kind() === "expression_statement" && statement.parent()?.kind() === "program";
  const returned = factory && FUNCTION_KINDS.has(factory.kind()) ? returnedExpression(factory) : null;
  const entries = returned?.kind() === "object" ? objectEntries(returned) : null;
  const exports = entries ? entries.map((e) => ({ name: e.key, keyNode: e.keyNode, value: e.value, staticValue: tryStatic(e.value) })) : null;
  const optionsNode = args[2] ?? null;
  const options = optionsNode ? tryStatic(optionsNode) : undefined;
  const captures = factory && FUNCTION_KINDS.has(factory.kind()) ? capturesOf(factory) : [];
  return {
    node: use.call,
    method: use.method as ModuleMock["method"],
    module: stringValue(args[0]),
    moduleNode: args[0] ?? null,
    factory,
    optionsNode,
    virtual: !!options && typeof options === "object" && !Array.isArray(options) && options.virtual === true,
    topLevel: top,
    returned: returned?.kind() === "object" ? returned : null,
    exports,
    esModule: exports?.some((e) => e.name === "__esModule" && e.staticValue === true) ?? false,
    requireActuals: factory ? all.filter((u) => u.method === "requireActual" && u.call && inside(factory, u.call)).map((u) => u.call!) : [],
    captures,
    illegalCaptures: captures.filter((c) => !/^mock/i.test(c.text())),
  };
}

function inside(outer: SgNode, inner: SgNode): boolean {
  return outer.range().start.index <= inner.range().start.index && inner.range().end.index <= outer.range().end.index;
}

/** Identifiers in `fn` declared outside it. */
export function capturesOf(fn: SgNode): SgNode[] {
  const out: SgNode[] = [];
  for (const id of fn.findAll({ rule: { kind: "identifier" } })) {
    const parent = id.parent();
    if (parent?.kind() === "member_expression" && parent.field("property")?.range().start.index === id.range().start.index) continue;
    const declaration = definitionOf(id);
    if (!declaration) continue;
    const at = declaration.range().start.index;
    if (at >= fn.range().start.index && at < fn.range().end.index) continue;
    out.push(id);
  }
  return out;
}

/** Jest 29's `useFakeTimers` options. */
export const FAKE_TIMER_OPTIONS = new Set(["advanceTimers", "doNotFake", "now", "timerLimit", "legacyFakeTimers"]);

/** `jest.useFakeTimers(...)` and the other timer calls. */
export interface TimerCall {
  node: SgNode;
  method: string;
  optionsNode: SgNode | null;
  /** `useFakeTimers` options when they are a literal object. */
  options: Static | undefined;
  /** Each option of a `useFakeTimers` object literal (null when it has spreads or computed keys). */
  entries: { key: string; keyNode: SgNode; value: SgNode; staticValue: Static | undefined }[] | null;
  /** `useFakeTimers` options Jest 29 doesn't have. */
  unknownOptions: string[];
  /**
   * `useFakeTimers`: `legacy` with `legacyFakeTimers: true` (or the config's
   * `fakeTimers.legacyFakeTimers`), `modern` otherwise, null when the
   * options aren't literal.
   */
  mode: "modern" | "legacy" | null;
  /** Comments inside the options object. */
  commented: boolean;
}

export function readTimerCall(use: JestUse, legacyByConfig: boolean): TimerCall | null {
  if (!use.call || use.category !== "timers") return null;
  const optionsNode = use.method === "useFakeTimers" ? (use.args[0] ?? null) : null;
  const options = optionsNode ? tryStatic(optionsNode) : undefined;
  const object = unwrap(optionsNode);
  const entries = object?.kind() === "object" ? (objectEntries(object)?.map((e) => ({ ...e, staticValue: tryStatic(e.value) })) ?? null) : null;
  const legacy = entries?.find((e) => e.key === "legacyFakeTimers")?.staticValue;
  let mode: TimerCall["mode"] = null;
  if (use.method === "useFakeTimers") {
    if (!optionsNode) mode = legacyByConfig ? "legacy" : "modern";
    else if (entries && (legacy === true || legacy === false || legacy === undefined)) mode = legacy === true || (legacy === undefined && legacyByConfig) ? "legacy" : "modern";
  }
  return {
    node: use.call,
    method: use.method!,
    optionsNode,
    options,
    entries,
    unknownOptions: entries?.filter((e) => !FAKE_TIMER_OPTIONS.has(e.key)).map((e) => e.key) ?? [],
    mode,
    commented: !!object && object.findAll({ rule: { kind: "comment" } }).length > 0,
  };
}
