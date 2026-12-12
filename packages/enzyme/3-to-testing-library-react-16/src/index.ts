// @codemod-models/enzyme-3-to-testing-library-react-16: Enzyme 3 tests to
// @testing-library/react 16. Reads Enzyme with @codemod-models/enzyme-3 and
// tests with @codemod-models/jest-29, and writes with
// @codemod-models/testing-library-react-16. All three are created with
// { checkVersion: false }: the project still declares Enzyme while the
// code moves, and the tests may run under another Jest-style runner.
//
// It moves the wrappers whose every use has the same meaning on the
// rendered DOM, and leaves the rest as they were, with a
// `/* TODO(enzyme-to-rtl): ... */` line above the Enzyme import they need.

import type { SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { enzyme, type Enzyme3, type Import, type RenderCall, type WrapperUse } from "@codemod-models/enzyme-3";
import { jest, type TestCall } from "@codemod-models/jest-29";
import { testingLibrary, type TestingLibraryReact16 } from "@codemod-models/testing-library-react-16";

export const MARKER = "TODO(enzyme-to-rtl):";
/** The comment Dot's codemod puts above an Enzyme import it leaves. */
export const TODO = `/* ${MARKER} Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */`;

export interface FileResult {
  changes: CommitChange[];
  /** Why Enzyme was left in the file (its import got a TODO line), or null. */
  left: string | null;
  /** Every reason a wrapper or import stayed, in order. */
  reasons: string[];
  /** Some render moved to Testing Library. */
  migrated: boolean;
  /** The file only sets Enzyme up (`configure` and adapter imports); with `setupFiles: "skip"` it is left untouched for the caller. */
  setupOnly: boolean;
}

export interface MigrateFileOptions {
  /** `flag` (the default, as Dot's codemod): a setup-only file gets the TODO line. `skip`: returned untouched with `setupOnly: true`. */
  setupFiles?: "flag" | "skip";
}

const NONE: FileResult = { changes: [], left: null, reasons: [], migrated: false, setupOnly: false };

/** The selectors Dot's codemod moves: an optional host tag with classes and ids, or one `[data-testid=...]`. */
const SELECTOR = /^(?:[a-z][a-z0-9-]*)?(?:(?:[.#][a-zA-Z_][a-zA-Z_0-9-]*)+|\[data-testid=(?:"[a-zA-Z_0-9-]+"|'[a-zA-Z_0-9-]+'|[a-zA-Z_][a-zA-Z_0-9-]*)\])?$/;
/** Attributes that make `shallow` and `mount` (or Enzyme and the DOM) disagree on a host tree. */
const HOST_UNSAFE_ATTRIBUTES = new Set(["dangerouslySetInnerHTML", "ref", "disabled", "autoFocus"]);
const IDENTIFIER_KINDS = ["identifier", "type_identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern", "jsx_identifier", "property_identifier"];

type Plan = { kind: "text" | "length" | "exists" | "simulate"; node: SgNode; selector?: string; event?: string; payload?: string };

function same(a: SgNode | null | undefined, b: SgNode | null | undefined): boolean {
  return !!a && !!b && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
}

function contains(outer: SgNode, inner: SgNode): boolean {
  return outer.range().start.index <= inner.range().start.index && inner.range().end.index <= outer.range().end.index;
}

function named(node: SgNode | null | undefined): SgNode[] {
  return node?.children().filter((n) => n.isNamed() && n.kind() !== "comment") ?? [];
}

function descendants(node: SgNode): SgNode[] {
  const out: SgNode[] = [];
  const stack = [node];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    stack.push(...n.children());
  }
  return out;
}

/** No comments, optional chains, type arguments or parse errors anywhere inside. */
function clean(node: SgNode): boolean {
  return !descendants(node).some((n) => ["comment", "optional_chain", "type_arguments", "ERROR"].includes(n.kind()));
}

/** A single- or double-quoted string literal without escapes or line breaks. */
function plainString(node: SgNode | null | undefined): string | null {
  if (node?.kind() !== "string") return null;
  const text = node.text();
  return /^(['"])[\s\S]*\1$/.test(text) && !/[\\\r\n]/.test(text) ? text.slice(1, -1) : null;
}

/** `name(...)` called directly: no optional call, no type arguments. */
function directCall(call: SgNode | null | undefined, callee: SgNode): boolean {
  return call?.kind() === "call_expression" && same(call.field("function"), callee) && !call.children().some((n) => ["optional_chain", "type_arguments"].includes(n.kind()));
}

/** `{ target: { value: "x" } }` or `{ target: { checked: true } }`: the change payloads `fireEvent.change` sets the same way. */
function changePayload(node: SgNode | undefined): string | undefined {
  if (node?.kind() !== "object" || !clean(node)) return;
  const parts = named(node);
  if (parts.length !== 1 || parts[0].kind() !== "pair" || parts[0].field("key")?.text() !== "target") return;
  const target = parts[0].field("value");
  if (target?.kind() !== "object") return;
  const values = named(target);
  const pair = values[0];
  const value = pair?.field("value");
  if (values.length !== 1 || pair.kind() !== "pair" || !value) return;
  if (pair.field("key")?.text() === "value" && value.kind() === "string") return node.text();
  if (pair.field("key")?.text() === "checked" && ["true", "false"].includes(value.kind())) return node.text();
}

/** What one wrapper use becomes, or null when it has no DOM equivalent the migration trusts. */
export function planUse(use: WrapperUse): Plan | null {
  if (use.escapes || use.written || !use.steps.length) return null;
  let [step, next] = use.steps;
  let selector: string | undefined;
  if (step.method === "find") {
    const query = plainString(step.args[0]);
    if (!step.call || step.args.length !== 1 || !query || !SELECTOR.test(query) || !clean(step.node)) return null;
    selector = query;
    if (!next) return null;
    step = next;
  }
  if (step.method === "length" && selector) {
    const context = step.memberNode.parent()?.kind() ?? "";
    if (!["assignment_expression", "augmented_assignment_expression", "update_expression", "unary_expression"].includes(context))
      return { kind: "length", node: step.memberNode, selector };
  }
  if (!step.call || !clean(step.node)) return null;
  if ((step.method === "text" || (step.method === "exists" && selector)) && !step.args.length) return { kind: step.method as "text" | "exists", node: step.node, selector };
  if (step.method !== "simulate" || !selector || step.node.parent()?.kind() !== "expression_statement") return null;
  const event = plainString(step.args[0]);
  if (event === "click" && step.args.length === 1) return { kind: "simulate", node: step.node, selector, event };
  const payload = changePayload(step.args[1]);
  if (event === "change" && step.args.length === 2 && payload) return { kind: "simulate", node: step.node, selector, event, payload };
  return null;
}

/** A plan's replacement text, built with the Testing Library model. */
export function printPlan(plan: Plan, wrapper: string, names: { fireEvent: string }, tl: TestingLibraryReact16): string {
  const prefix = plan.node.parent()?.kind() === "expression_statement" && plan.kind !== "length" ? "void " : "";
  if (!plan.selector) return `${prefix}(${wrapper}.container.textContent ?? "")`;
  const selector = JSON.stringify(plan.selector);
  if (plan.kind === "length") return `${tl.containerQueryText(wrapper, plan.selector, { all: true })}.length`;
  if (plan.kind === "exists") return `${prefix}(${tl.containerQueryText(wrapper, plan.selector)} !== null)`;
  const value = plan.kind === "text" ? '(element.textContent ?? "")' : tl.fireEventText(plan.event!, "element", plan.payload, { fireEvent: names.fireEvent });
  return `${prefix}((matches = ${tl.containerQueryText(wrapper, plan.selector, { all: true })}) => { const element = matches[0]; if (matches.length !== 1 || !element) throw new Error("Expected exactly one element matching " + ${selector}); return ${value}; })()`;
}

/** Whether a render's element renders the same DOM under `shallow` as under `mount`: plain host elements only, literal children, nothing ref- or focus-dependent. */
function hostSafe(render: RenderCall, allowHandlers: boolean): boolean {
  const facts = render.element;
  return (
    !!facts &&
    facts.hostOnly &&
    !facts.dynamicChildren &&
    !facts.spreads &&
    !facts.attributes.some((a) => HOST_UNSAFE_ATTRIBUTES.has(a)) &&
    (allowHandlers || !facts.handlers.length)
  );
}

/** The test (`it`/`test`, optionally `.only`) whose callback holds `node`. */
function testHolding(node: SgNode, tests: TestCall[]): TestCall | null {
  return tests.find((t) => ["it", "test"].includes(t.apiNode.text()) && t.modifiers.every((m) => m === "only") && !!t.fn && contains(t.fn, node)) ?? null;
}

interface StatementPlan {
  node: SgNode;
  items: Import[];
  complete: boolean;
  replaced: boolean;
  covered: boolean;
}

/**
 * Move one test file's Enzyme wrappers to Testing Library where every use
 * of the wrapper has the same meaning on the rendered DOM: `mount` (or
 * `shallow` of plain host elements) inside a test, read with `text()`,
 * `find(sel).text()`, `.length`, `.exists()`, or a `click`/`change`
 * `simulate` on a host tree. The Enzyme import goes when nothing else
 * needs it; otherwise it stays with a TODO line.
 */
export function migrateFile(node: SgNode, options: MigrateFileOptions = {}): FileResult {
  const root = node.getRoot().root();
  const ez: Enzyme3 = enzyme({ checkVersion: false });
  const tl = testingLibrary({ checkVersion: false });
  const jt = jest({ checkVersion: false });
  const imports = ez.findImports(root);
  const opaque = ez.findOpaqueBindings(root);
  if (!imports.length && !opaque.length) return NONE;
  if (options.setupFiles === "skip" && !opaque.length && ez.isSetupFile(root) && imports.every((i) => !["mount", "shallow", "render"].includes(i.name)))
    return { ...NONE, setupOnly: true };

  const all = descendants(root);
  const lexemes = all.filter((n) => IDENTIFIER_KINDS.includes(n.kind()));
  const fresh = (candidate: string) => {
    while (lexemes.some((n) => n.text() === candidate)) candidate += "_";
    return candidate;
  };
  const reasons: string[] = [];
  const disabled =
    all.some((n) => n.kind() === "ERROR" || n.kind() === "with_statement") || lexemes.some((n) => n.text() === "eval" || /\\[ux]/.test(n.text()));
  if (disabled) reasons.push("The file has parse errors, `with` or `eval`.");
  const errorShadowed = lexemes.some(
    (n) => n.text() === "Error" && ["identifier", "type_identifier"].includes(n.kind()) && (same(n.parent()?.field("name"), n) || ez.definitionOf(n) !== null),
  );
  const names = { render: fresh("rtlRender"), fireEvent: fresh("rtlFireEvent") };
  const renders = ez.findRenders(root);
  const uses = ez.findWrapperUses(root);
  const tests = jt.findTests(root);

  const order = new Map<number, SgNode>();
  for (const s of [...imports.map((i) => i.statementNode), ...opaque.map((o) => o.statementNode)]) order.set(s.range().start.index, s);
  const statements: StatementPlan[] = [...order.values()]
    .sort((a, b) => a.range().start.index - b.range().start.index)
    .map((s) => ({ node: s, items: [], complete: false, replaced: false, covered: false }));

  const edits: CommitChange[] = [];
  let usedFire = false;
  for (const statement of statements) {
    const own = imports.filter((i) => same(i.statementNode, statement.node));
    const requireOk =
      statement.node.kind() !== "import_statement" &&
      statement.node.children().some((c) => c.kind() === "const") &&
      named(statement.node).length === 1 &&
      !named(statement.node)[0].field("type") &&
      named(statement.node)[0].field("name")?.kind() === "object_pattern";
    const usable = clean(statement.node) && (statement.node.kind() === "import_statement" ? !statement.node.children().some((c) => c.kind() === "type") : requireOk);
    statement.items = usable ? own.filter((i) => (i.name === "mount" || i.name === "shallow") && !i.typeOnly) : [];
    const specifiers = statement.node.kind() === "import_statement" ? statement.node.findAll({ rule: { kind: "import_specifier" } }).length : named(named(statement.node)[0]?.field("name")).length;
    statement.covered = statement.items.length > 0 && own.length === statement.items.length && specifiers === statement.items.length;
    statement.complete = !disabled && statement.items.length > 0;
    if (!statement.items.length) reasons.push(own.length ? `Enzyme API other than mount/shallow: ${own.map((i) => i.name).join(", ")}.` : "Enzyme is re-exported, required dynamically, or imported in a form the migration doesn't read.");

    for (const item of statement.items) {
      const refs = ez.referencesOf(item.localNode);
      if (!refs.length || !refs.every((r) => directCall(r.parent(), r)) || disabled) {
        statement.complete = false;
        if (!disabled) reasons.push(`${item.local} is ${refs.length ? "used other than as a direct call" : "never called"}.`);
        continue;
      }
      for (const ref of refs) {
        const call = ref.parent()!;
        const render = renders.find((r) => same(r.node, call));
        const binding = render?.binding;
        const fail = (why: string) => {
          statement.complete = false;
          reasons.push(`${render?.binding?.nameNode.text() ?? item.local + "(...)"} (line ${call.range().start.line + 1}): ${why}`);
        };
        if (!render || !render.elementNode || render.optionsNode || !render.element || render.element.name === null || !clean(render.node)) {
          fail("the render takes options, comments, or no JSX element.");
          continue;
        }
        if (item.name === "shallow" && !hostSafe(render, false)) {
          fail("shallow rendering of components or dynamic content has no DOM equivalent.");
          continue;
        }
        if (!binding || binding.assigned || binding.declarationKind !== "const" || binding.typed || binding.shared || binding.exported) {
          fail("the wrapper isn't a plain `const` of its own.");
          continue;
        }
        const scope = binding.statement.parent();
        if (!scope || !["statement_block", "program"].includes(scope.kind()) || !testHolding(binding.statement, tests)) {
          fail("the wrapper is created outside a test.");
          continue;
        }
        const wrapperUses = uses.filter((u) => u.render === render.index);
        const plans = wrapperUses.map(planUse);
        if (!plans.length || !plans.every((p): p is Plan => p !== null)) {
          fail("a use of the wrapper has no DOM equivalent (traversal, props, state, instance, or an unsupported selector or event).");
          continue;
        }
        if (plans.some((p) => p.kind === "simulate") && (item.name === "shallow" || !hostSafe(render, true))) {
          fail("events on a component tree need review (composite handlers, synthetic payloads).");
          continue;
        }
        if (errorShadowed && plans.some((p) => p.selector && (p.kind === "text" || p.kind === "simulate"))) {
          fail("a local `Error` shadows the global.");
          continue;
        }
        const ordered = [...plans].sort((a, b) => a.node.range().start.index - b.node.range().start.index);
        if (ordered.some((p, i) => i > 0 && ordered[i - 1].node.range().end.index > p.node.range().start.index)) {
          fail("wrapper uses nest inside each other.");
          continue;
        }
        edits.push(replace(ref, names.render), ...ordered.map((p) => replace(p.node, printPlan(p, binding.nameNode.text(), names, tl))));
        statement.replaced = true;
        usedFire ||= ordered.some((p) => p.kind === "simulate");
      }
    }
  }

  const converted = statements.filter((s) => s.replaced);
  const anchor = converted[0] ?? null;
  const fields = [{ name: "render", as: names.render }, ...(usedFire ? [{ name: "fireEvent", as: names.fireEvent }] : [])];
  const flagged = (s: SgNode) => {
    const prev = s.prev();
    return prev?.kind() === "comment" && prev.text().includes(TODO.slice(3, -3));
  };
  let left = false;
  for (const statement of statements) {
    const keep = !(statement.complete && statement.covered);
    const isAnchor = !!anchor && same(anchor.node, statement.node);
    const header = isAnchor ? tl.importText(fields, { style: statement.node.kind() === "import_statement" ? "import" : "require" }) : null;
    if (!keep) {
      edits.push(replace(statement.node, header ?? ""));
      continue;
    }
    left = true;
    const todo = flagged(statement.node) ? "" : `${TODO}\n`;
    const prefix = (header ? `${header}\n` : "") + todo;
    // Replacing the whole statement would restyle the header to the file's semicolon style; the leading keyword keeps it as written.
    const keyword = statement.node.children()[0];
    if (prefix) edits.push(replace(keyword, prefix + keyword.text()));
  }
  return {
    changes: edits,
    left: left ? (reasons[0] ?? "Review remaining Enzyme usage.") : null,
    reasons,
    migrated: converted.length > 0,
    setupOnly: false,
  };
}

/** The Enzyme setup of a file (`configure` calls, Enzyme and adapter imports) removed: the whole file emptied when nothing else is in it. */
export function stripSetup(node: SgNode): CommitChange[] {
  const root = node.getRoot().root();
  const ez = enzyme({ checkVersion: false });
  const removed: SgNode[] = [];
  const edits: CommitChange[] = [];
  for (const call of ez.findConfigureCalls(root)) {
    edits.push(...ez.removeConfigure(call));
    removed.push(call.node.parent()!);
  }
  const byStatement = new Map<number, Import[]>();
  for (const binding of [...ez.findImports(root), ...ez.findAdapterImports(root)]) {
    const key = binding.statementNode.range().start.index;
    byStatement.set(key, [...(byStatement.get(key) ?? []), binding]);
  }
  for (const bindings of byStatement.values()) {
    edits.push(...ez.removeBindings(bindings));
    removed.push(bindings[0].statementNode);
  }
  const rest = named(root).filter((s) => !removed.some((r) => same(r, s)));
  if (!rest.length) return [replace(root, "")];
  return edits;
}

/** The file with the TODO line above its first Enzyme statement (nothing when it is already there). */
export function flagFile(node: SgNode): CommitChange[] {
  const root = node.getRoot().root();
  const ez = enzyme({ checkVersion: false });
  const first = [...ez.findImports(root).map((i) => i.statementNode), ...ez.findOpaqueBindings(root).map((o) => o.statementNode)].sort(
    (a, b) => a.range().start.index - b.range().start.index,
  )[0];
  if (!first) return [];
  const prev = first.prev();
  if (prev?.kind() === "comment" && prev.text().includes(MARKER)) return [];
  return [replace(first, `${TODO}\n${first.text()}`)];
}
