// Suites, tests and hooks, read through Mocha's bindings, with the callback
// facts Mocha gives meaning to: `this` (the Mocha context), the `done`
// parameter, and what the callback returns.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, contains, FUNCTION_KINDS, named, stringValue, unwrap, walk } from "./ast.ts";

export type TestKind = "suite" | "test" | "hook";
/** When a hook runs, whatever the interface calls it. */
export type HookPhase = "beforeAll" | "afterAll" | "beforeEach" | "afterEach";

export const SUITES = new Set(["describe", "context", "xdescribe", "xcontext", "suite"]);
export const TESTS = new Set(["it", "specify", "xit", "xspecify", "test"]);
export const HOOKS: Record<string, HookPhase> = {
  before: "beforeAll", after: "afterAll", beforeEach: "beforeEach", afterEach: "afterEach",
  suiteSetup: "beforeAll", suiteTeardown: "afterAll", setup: "beforeEach", teardown: "afterEach",
};
export const SKIPPED_NAMES = new Set(["xdescribe", "xcontext", "xit", "xspecify"]);
const MODIFIERS = new Set(["only", "skip"]);

/** A use of `this` (the Mocha context) in a callback: `this.timeout(5000)`, `this.skip()`, `this.currentTest`. */
export interface ContextUse {
  node: SgNode;
  /** The member read: `timeout`, `skip`, `retries`, `slow`, `currentTest`; null for `this` used whole. */
  member: string | null;
}

/** One suite, test or hook call. */
export interface TestCall {
  kind: TestKind;
  /** The whole call: `it.only("x", fn)`. */
  node: SgNode;
  /** The Mocha export it starts from: `describe`, `context`, `it`, `xit`, `before`, `suiteSetup`. */
  api: string;
  /** The identifier naming that export, to rename it. */
  apiNode: SgNode;
  /** The chain after the export: `["only"]`, `["skip"]`. */
  modifiers: string[];
  /** The callee: `it.only`. */
  calleeNode: SgNode;
  /** For hooks, when it runs. */
  phase: HookPhase | null;
  /** `.only`. */
  focused: boolean;
  /** `.skip`, `xit`/`xdescribe`..., or a test without a callback (pending). */
  skipped: boolean;
  /** A test with no callback: Mocha reports it as pending. */
  pending: boolean;
  /** The arguments, in order. */
  args: SgNode[];
  /** The title (tests and suites), or a hook's description (`before("seed", fn)`). */
  titleNode: SgNode | null;
  /** The title when it is a string literal. */
  title: string | null;
  /** The callback, when it is a function written in place. */
  fn: SgNode | null;
  /** The callback argument when it isn't a function written in place (`it("x", helper)`). */
  fnRef: SgNode | null;
  /** `function` callback (has its own `this`) rather than an arrow function. */
  usesFunction: boolean;
  /** Uses of the Mocha context through `this` in the callback (nested arrows included, nested functions not). */
  context: ContextUse[];
  /** The callback's first parameter: Mocha's `done` callback. */
  doneNode: SgNode | null;
  /** The callback's parameter nodes. */
  params: SgNode[];
  async: boolean;
  /** What the callback returns: `return <value>` in its own body, or an arrow's expression body (any may be a promise). */
  returned: SgNode[];
  /** The innermost suite this call is inside, by index into the file's calls. */
  parent: number | null;
  index: number;
}

interface Chain {
  base: SgNode;
  props: SgNode[];
}

/** `a.b.c` as its base identifier and property nodes; null when any part is computed or optional. */
export function chainOf(node: SgNode | null | undefined): Chain | null {
  const props: SgNode[] = [];
  let current = unwrap(node);
  while (current && current.kind() === "member_expression") {
    if (current.children().some((c) => c.kind() === "optional_chain")) return null;
    const prop = current.field("property");
    if (!prop || prop.kind() !== "property_identifier") return null;
    props.unshift(prop);
    current = unwrap(current.field("object"));
  }
  if (!current || current.kind() !== "identifier") return null;
  return { base: current, props };
}

/** The test calls of `root`'s subtree, outer first. */
export function findTestCalls(root: SgNode, exportOf: (id: SgNode) => string | null): TestCall[] {
  const out: TestCall[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const read = readTestCall(call, exportOf);
    if (read) out.push(read);
  }
  out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
  out.forEach((c, i) => (c.index = i));
  for (const c of out) {
    let parent: TestCall | null = null;
    for (const s of out) if (s !== c && s.kind === "suite" && s.fn && contains(s.fn, c.node) && (!parent || contains(parent.fn!, s.node))) parent = s;
    c.parent = parent?.index ?? null;
  }
  return out;
}

function readTestCall(call: SgNode, exportOf: (id: SgNode) => string | null): TestCall | null {
  if (call.children().some((c) => c.kind() === "optional_chain" || c.kind() === "type_arguments")) return null;
  const chain = chainOf(call.field("function"));
  if (!chain) return null;
  const api = exportOf(chain.base);
  if (!api) return null;
  const kind: TestKind | null = SUITES.has(api) ? "suite" : TESTS.has(api) ? "test" : HOOKS[api] ? "hook" : null;
  if (!kind) return null;
  const modifiers = chain.props.map((p) => p.text());
  if (modifiers.length > 1 || modifiers.some((m) => !MODIFIERS.has(m))) return null;
  if (kind === "hook" && modifiers.length) return null;
  const args = callArgs(call);
  const fnIndex = args.findIndex((a) => FUNCTION_KINDS.has(unwrap(a)?.kind() ?? ""));
  const fn = fnIndex >= 0 ? unwrap(args[fnIndex]) : null;
  const first = args[0] ?? null;
  const titleNode = kind === "hook" ? (first && (first.kind() === "string" || first.kind() === "template_string") && args.length > 1 ? first : null) : first;
  const fnRef = !fn ? (kind === "hook" ? (args.at(-1) ?? null) : (args[1] ?? null)) : null;
  const params = fn ? (fn.field("parameter") ? [fn.field("parameter")!] : named(fn.field("parameters"))) : [];
  const pending = kind === "test" && !fn && !fnRef;
  return {
    kind,
    node: call,
    api,
    apiNode: chain.base,
    modifiers,
    calleeNode: call.field("function")!,
    phase: kind === "hook" ? HOOKS[api] : null,
    focused: modifiers.includes("only"),
    skipped: modifiers.includes("skip") || SKIPPED_NAMES.has(api) || pending,
    pending,
    args,
    titleNode,
    title: titleNode ? stringValue(titleNode) : null,
    fn,
    fnRef,
    usesFunction: !!fn && fn.kind() !== "arrow_function",
    context: fn ? contextUses(fn) : [],
    doneNode: params[0] ?? null,
    params,
    async: !!fn && fn.children().some((c) => c.kind() === "async"),
    returned: fn ? returnedValues(fn) : [],
    parent: null,
    index: 0,
  };
}

/** The function whose `this` a node sees: the nearest enclosing non-arrow function. */
function thisOwner(node: SgNode): SgNode | null {
  return node.ancestors().find((a) => FUNCTION_KINDS.has(a.kind()) && a.kind() !== "arrow_function") ?? null;
}

function contextUses(fn: SgNode): ContextUse[] {
  if (fn.kind() === "arrow_function") return [];
  const out: ContextUse[] = [];
  for (const t of fn.findAll({ rule: { kind: "this" } })) {
    const owner = thisOwner(t);
    if (!owner || owner.range().start.index !== fn.range().start.index) continue;
    const parent = t.parent();
    const member = parent?.kind() === "member_expression" && parent.field("object")?.range().start.index === t.range().start.index ? (parent.field("property")?.text() ?? null) : null;
    out.push({ node: t, member });
  }
  return out;
}

/** The values the function's own body returns (nested functions don't count). */
function returnedValues(fn: SgNode): SgNode[] {
  const body = fn.field("body");
  if (!body) return [];
  if (body.kind() !== "statement_block") return [body];
  const out: SgNode[] = [];
  for (const n of walk(body)) {
    if (n.kind() !== "return_statement" || !named(n).length) continue;
    const owner = n.ancestors().find((a) => FUNCTION_KINDS.has(a.kind()));
    if (owner && owner.range().start.index === fn.range().start.index) out.push(named(n)[0]);
  }
  return out;
}
