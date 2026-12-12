// Suites, tests, hooks and assertions, read through the runner's bindings.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, contains, FUNCTION_KINDS, keyName, named, same, stringValue, unwrap } from "./ast.ts";
import { definitionOf } from "./bindings.ts";

/** What the reader needs to know about a runner. */
export interface Runner {
  /** The runner's export an identifier refers to, or null. */
  exportOf(identifier: SgNode): string | null;
  suites: ReadonlySet<string>;
  tests: ReadonlySet<string>;
  hooks: ReadonlySet<string>;
  /** Chain properties that are modifiers (`only`, `skip`, `each`...). */
  modifiers: ReadonlySet<string>;
  /** Modifiers that take arguments before the title (`each`, `skipIf`...). */
  tableModifiers: ReadonlySet<string>;
  /** Exports that are focused or skipped by name (`fit`, `xit`). */
  focusedNames: ReadonlySet<string>;
  skippedNames: ReadonlySet<string>;
  snapshotMatchers: ReadonlySet<string>;
}

export type TestKind = "suite" | "test" | "hook";

/** One `describe`, `it`/`test` or hook call. */
export interface TestCall {
  kind: TestKind;
  /** The whole call: `it.only("x", fn)`, `it.each(table)("x", fn)`. */
  node: SgNode;
  /** The runner export it starts from: `describe`, `it`, `test`, `fit`, `beforeEach`. */
  api: string;
  /** The identifier naming that export, to rename it. */
  apiNode: SgNode;
  /** The chain after the export, in order: `["skip", "each"]`. */
  modifiers: string[];
  /** The callee up to the title's arguments: `it.only`, `it.each(table)`. */
  calleeNode: SgNode;
  /** `.only`, or a focused export (`fit`). */
  focused: boolean;
  /** `.skip`, `.todo`, or a skipped export (`xit`). */
  skipped: boolean;
  todo: boolean;
  each: boolean;
  concurrent: boolean;
  /** The arguments of `.each(...)`, `.skipIf(...)` and friends. */
  tableNodes: SgNode[];
  /** The title argument (tests and suites). */
  titleNode: SgNode | null;
  /** The title when it is a string literal. */
  title: string | null;
  /** The callback. */
  fn: SgNode | null;
  /** The timeout or options argument after the callback. */
  optionsNode: SgNode | null;
  /** The innermost suite this call is inside, by index into the file's calls. */
  parent: number | null;
  index: number;
}

/** `expect(...)...matcher(...)` */
export interface Assertion {
  /** The matcher call: `expect(a).not.toBe(b)`. */
  node: SgNode;
  /** The `expect(...)` call. */
  expectNode: SgNode;
  /** `expect.soft`, `expect.poll`: the member after `expect`, else null. */
  variant: string | null;
  subject: SgNode | null;
  matcher: string;
  matcherNode: SgNode;
  args: SgNode[];
  negated: boolean;
  /** `resolves` or `rejects`. */
  promise: "resolves" | "rejects" | null;
  snapshot: boolean;
  /** The innermost test or hook it runs in, by index into the file's calls; null at the top level or in a helper. */
  owner: number | null;
}

/** `expect.assertions(n)`, `expect.hasAssertions()`, `expect.any(...)` and other calls on `expect` itself. */
export interface ExpectCall {
  node: SgNode;
  method: string;
  args: SgNode[];
}

/** A call to Vitest's `assert` or one of its methods. */
export interface AssertCall {
  node: SgNode;
  /** `equal`, `isOk`, etc.; null for `assert(...)` itself. */
  method: string | null;
  args: SgNode[];
  /** The innermost test or hook containing the call, like `Assertion.owner`. */
  owner: number | null;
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
export function findTestCalls(root: SgNode, runner: Runner): TestCall[] {
  const out: TestCall[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const read = readTestCall(call, runner);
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

function readTestCall(call: SgNode, runner: Runner): TestCall | null {
  let callee = call.field("function");
  const tableNodes: SgNode[] = [];
  // it.each(table)("title", fn): the inner call is the callee.
  if (callee?.kind() === "call_expression") {
    const innerChain = chainOf(callee.field("function"));
    const last = innerChain?.props.at(-1)?.text();
    if (!innerChain || !last || !runner.tableModifiers.has(last)) return null;
    tableNodes.push(...callArgs(callee));
    callee = callee.field("function");
  } else if (isTableCallee(call, runner)) return null;
  const chain = chainOf(callee);
  if (!chain) return null;
  const api = runner.exportOf(chain.base);
  if (!api) return null;
  const kind: TestKind | null = runner.suites.has(api) ? "suite" : runner.tests.has(api) ? "test" : runner.hooks.has(api) ? "hook" : null;
  if (!kind) return null;
  const modifiers = chain.props.map((p) => p.text());
  if (modifiers.some((m) => !runner.modifiers.has(m))) return null;
  if (kind === "hook" && modifiers.length) return null;
  const args = callArgs(call);
  const fnIndex = args.findIndex((a) => FUNCTION_KINDS.has(unwrap(a)?.kind() ?? ""));
  const titleNode = kind === "hook" ? null : (args[0] ?? null);
  const fn = fnIndex >= 0 ? unwrap(args[fnIndex]) : null;
  return {
    kind,
    node: call,
    api,
    apiNode: chain.base,
    modifiers,
    calleeNode: call.field("function")!,
    focused: modifiers.includes("only") || runner.focusedNames.has(api),
    skipped: modifiers.includes("skip") || modifiers.includes("todo") || runner.skippedNames.has(api),
    todo: modifiers.includes("todo"),
    each: modifiers.includes("each") || modifiers.includes("for"),
    concurrent: modifiers.includes("concurrent"),
    tableNodes,
    titleNode,
    title: titleNode ? stringValue(titleNode) : null,
    fn,
    optionsNode: fnIndex >= 0 ? (args[fnIndex + 1] ?? null) : null,
    parent: null,
    index: 0,
  };
}

/** Whether `call` is the `it.each(table)` part of `it.each(table)(...)`. */
function isTableCallee(call: SgNode, runner: Runner): boolean {
  const parent = call.parent();
  if (parent?.kind() !== "call_expression" || parent.field("function")?.range().start.index !== call.range().start.index) return false;
  const last = chainOf(call.field("function"))?.props.at(-1)?.text();
  return !!last && runner.tableModifiers.has(last);
}

/** The assertions of `root`'s subtree, each with the test or hook it runs in. */
export function findAssertions(root: SgNode, runner: Runner, calls: TestCall[]): Assertion[] {
  const out: Assertion[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const read = readAssertion(call, runner, calls);
    if (read) out.push(read);
  }
  return out;
}

function assertionOwner(call: SgNode, calls: TestCall[]): TestCall | null {
  let owner: TestCall | null = null;
  for (const c of calls) if (c.kind !== "suite" && c.fn && contains(c.fn, call) && (!owner || contains(owner.fn!, c.node))) owner = c;
  return owner;
}

/** Does this reference use the test's own `expect`, either destructured or as `ctx.expect`? */
function isContextExpect(base: SgNode, member: boolean, owner: TestCall | null): boolean {
  if (owner?.kind !== "test" || !owner.fn || owner.api === "bench" || owner.modifiers.includes("each")) return false;
  // `.for` passes the row unchanged as the first argument, then the context.
  const parameters = owner.fn.field("parameter");
  const parameter = (parameters ? [parameters] : named(owner.fn.field("parameters")))[owner.modifiers.includes("for") ? 1 : 0];
  const pattern = parameter?.field("pattern") ?? parameter;
  if (!pattern) return false;
  const definition = definitionOf(base);
  if (!definition) return false;
  if (member) return pattern.kind() === "identifier" && (same(definition, parameter) || same(definition, pattern));
  if (pattern.kind() !== "object_pattern") return false;
  return named(pattern).some((part) => {
    if (part.kind() === "shorthand_property_identifier_pattern") return part.text() === "expect" && same(definition, part);
    if (part.kind() === "object_assignment_pattern") {
      const left = part.field("left");
      return left?.text() === "expect" && same(definition, left);
    }
    if (part.kind() !== "pair_pattern" || keyName(part.field("key")) !== "expect") return false;
    const value = part.field("value");
    return same(definition, value?.kind() === "assignment_pattern" ? value.field("left") : value);
  });
}

function readAssertion(call: SgNode, runner: Runner, calls: TestCall[]): Assertion | null {
  const callee = call.field("function");
  if (callee?.kind() !== "member_expression") return null;
  const matcherNode = callee.field("property");
  if (!matcherNode || matcherNode.kind() !== "property_identifier") return null;
  let negated = false;
  let promise: "resolves" | "rejects" | null = null;
  let current = unwrap(callee.field("object"));
  while (current?.kind() === "member_expression") {
    const prop = current.field("property")?.text();
    if (prop === "not") negated = true;
    else if (prop === "resolves" || prop === "rejects") promise = prop;
    else return null;
    current = unwrap(current.field("object"));
  }
  if (current?.kind() !== "call_expression") return null;
  const expectNode = current;
  const chain = chainOf(expectNode.field("function"));
  if (!chain) return null;
  const props = chain.props.map((prop) => prop.text());
  const member = props[0] === "expect";
  if (member) props.shift();
  const variant = props[0] ?? null;
  if (props.length > 1 || (variant !== null && variant !== "soft" && variant !== "poll")) return null;
  const owner = assertionOwner(call, calls);
  if (!(!member && runner.exportOf(chain.base) === "expect") && !isContextExpect(chain.base, member, owner)) return null;
  const matcher = matcherNode.text();
  return {
    node: call,
    expectNode,
    variant,
    subject: callArgs(expectNode)[0] ?? null,
    matcher,
    matcherNode,
    args: callArgs(call),
    negated,
    promise,
    snapshot: runner.snapshotMatchers.has(matcher),
    owner: owner?.index ?? null,
  };
}

/** Calls to Vitest's `assert` in `root`'s subtree. */
export function findAssertCalls(root: SgNode, runner: Runner, calls: TestCall[]): AssertCall[] {
  const out: AssertCall[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const chain = chainOf(call.field("function"));
    if (!chain || chain.props.length > 1 || runner.exportOf(chain.base) !== "assert") continue;
    out.push({ node: call, method: chain.props[0]?.text() ?? null, args: callArgs(call), owner: assertionOwner(call, calls)?.index ?? null });
  }
  return out;
}

/** Calls on `expect` itself: `expect.assertions(1)`, `expect.extend({...})`. */
export function findExpectCalls(root: SgNode, runner: Runner): ExpectCall[] {
  const out: ExpectCall[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const chain = chainOf(call.field("function"));
    if (!chain || chain.props.length !== 1 || runner.exportOf(chain.base) !== "expect") continue;
    const method = chain.props[0].text();
    if (method === "soft" || method === "poll") continue;
    out.push({ node: call, method, args: named(call.field("arguments")) });
  }
  return out;
}
