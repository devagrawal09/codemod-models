// Events (`fireEvent`, user-event, direct or through `userEvent.setup()`)
// and jest-dom matchers.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, named, same, unwrap } from "./ast.ts";
import { isApi, isUserEvent, type Import } from "./bindings.ts";
import { definitionOf } from "./scope.ts";

/** One `fireEvent.click(el, init)`, `fireEvent(el, event)`, `userEvent.type(el, "x")` or `await user.click(el)`. */
export interface EventCall {
  node: SgNode;
  api: "fireEvent" | "userEvent";
  /** `click`, `change`, `type`; null for `fireEvent(el, event)`. */
  event: string | null;
  targetNode: SgNode | null;
  /** The arguments after the target: an event init for `fireEvent`, text or options for user-event. */
  argNodes: SgNode[];
  /** A user-event call through an instance from `userEvent.setup()`. */
  instance: boolean;
  awaited: boolean;
}

/** jest-dom's matchers. */
export const JEST_DOM_MATCHERS = new Set([
  "toBeDisabled", "toBeEnabled", "toBeEmptyDOMElement", "toBeInTheDocument", "toBeInvalid", "toBeRequired", "toBeValid", "toBeVisible",
  "toContainElement", "toContainHTML", "toHaveAccessibleDescription", "toHaveAccessibleErrorMessage", "toHaveAccessibleName", "toHaveAttribute",
  "toHaveClass", "toHaveFocus", "toHaveFormValues", "toHaveStyle", "toHaveTextContent", "toHaveValue", "toHaveDisplayValue", "toBeChecked",
  "toBePartiallyChecked", "toHaveErrorMessage", "toHaveRole", "toBePressed", "toBePartiallyPressed", "toHaveSelection", "toBeEmpty", "toBeInTheDOM",
]);

/** `expect(x).toBeInTheDocument()`, `expect(x).not.toHaveClass("a")`. */
export interface JestDomAssertion {
  node: SgNode;
  matcher: string;
  negated: boolean;
  subjectNode: SgNode | null;
  args: SgNode[];
}

function isAwaited(call: SgNode): boolean {
  let n = call.parent();
  while (n?.kind() === "parenthesized_expression") n = n.parent();
  return n?.kind() === "await_expression";
}

/** Locals holding `userEvent.setup()`. */
function userInstances(root: SgNode, imports: Import[]): SgNode[] {
  const out: SgNode[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = unwrap(call.field("function"));
    if (fn?.kind() !== "member_expression" || fn.field("property")?.text() !== "setup" || !isUserEvent(fn.field("object"), imports)) continue;
    const declarator = call.parent();
    if (declarator?.kind() === "variable_declarator" && declarator.field("name")?.kind() === "identifier") out.push(declarator.field("name")!);
  }
  return out;
}

/** The event calls in `root`'s subtree. */
export function findEventsIn(root: SgNode, imports: Import[]): EventCall[] {
  const instances = userInstances(root.getRoot().root(), imports);
  const out: EventCall[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = unwrap(call.field("function"));
    const args = callArgs(call);
    if (isApi(fn, imports, "fireEvent")) {
      out.push({ node: call, api: "fireEvent", event: null, targetNode: args[0] ?? null, argNodes: args.slice(1), instance: false, awaited: isAwaited(call) });
      continue;
    }
    if (fn?.kind() !== "member_expression" || fn.children().some((c) => c.kind() === "optional_chain")) continue;
    const event = fn.field("property")?.text() ?? null;
    const object = unwrap(fn.field("object"));
    if (event && isApi(object, imports, "fireEvent"))
      out.push({ node: call, api: "fireEvent", event, targetNode: args[0] ?? null, argNodes: args.slice(1), instance: false, awaited: isAwaited(call) });
    else if (event && event !== "setup" && isUserEvent(object, imports))
      out.push({ node: call, api: "userEvent", event, targetNode: args[0] ?? null, argNodes: args.slice(1), instance: false, awaited: isAwaited(call) });
    else if (event && object?.kind() === "identifier" && instances.some((i) => same(i, definitionOf(object))))
      out.push({ node: call, api: "userEvent", event, targetNode: args[0] ?? null, argNodes: args.slice(1), instance: true, awaited: isAwaited(call) });
  }
  return out;
}

/** The jest-dom matcher calls in `root`'s subtree, whatever runner's `expect` they hang off. */
export function findJestDomAssertionsIn(root: SgNode): JestDomAssertion[] {
  const out: JestDomAssertion[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    if (fn?.kind() !== "member_expression") continue;
    const matcher = fn.field("property")?.text() ?? "";
    if (!JEST_DOM_MATCHERS.has(matcher)) continue;
    let object = unwrap(fn.field("object"));
    let negated = false;
    while (object?.kind() === "member_expression" && object.field("property")?.text() === "not") {
      negated = true;
      object = unwrap(object.field("object"));
    }
    if (object?.kind() !== "call_expression") continue;
    out.push({ node: call, matcher, negated, subjectNode: callArgs(object)[0] ?? null, args: named(call.field("arguments")) });
  }
  return out;
}
