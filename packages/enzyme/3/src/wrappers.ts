// Renders (`mount`, `shallow`, `render`), the wrappers they return, and what
// each use of a wrapper does: its chain of traversals, reads and actions.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, FUNCTION_KINDS, named, objectEntries, same, stringValue, unwrap, walk } from "./ast.ts";
import { exportOf, RENDERERS, type Import } from "./bindings.ts";
import { definitionOf, referencesOf } from "./scope.ts";
import { parseSelector, type Selector } from "./selectors.ts";

export type RenderApi = "mount" | "shallow" | "render";

/** What a JSX element passed to a renderer is made of. */
export interface ElementFacts {
  /** The outermost element's name: `div`, `Panel`, `UI.Button`; null for a fragment. */
  name: string | null;
  /** The outermost element is a DOM element (lowercase, no dot or dash). */
  host: boolean;
  /** Every element in the tree is a plain DOM element (`[a-z][a-z0-9]*`). */
  hostOnly: boolean;
  /** The component names used anywhere in the tree. */
  components: string[];
  /** Every attribute name used in the tree, in order, repeats kept out. */
  attributes: string[];
  /** The `on*` handler props in the tree. */
  handlers: string[];
  /** Spread attributes (`{...props}`) anywhere in the tree. */
  spreads: boolean;
  /** Children computed by expressions other than literals (`{items.map(...)}`, `{label}`). */
  dynamicChildren: boolean;
}

/** `const wrapper = mount(...)`, or `wrapper = mount(...)` into a `let` declared elsewhere. */
export interface WrapperBinding {
  /** The identifier that declares the wrapper variable. */
  nameNode: SgNode;
  /** The declarator `wrapper = mount(...)`, or the `let wrapper` declarator an assignment writes to. */
  declarator: SgNode;
  /** The declaration statement (`const wrapper = ...;`). */
  statement: SgNode;
  declarationKind: "const" | "let" | "var";
  /** Its declaration has a type annotation (`const w: ReactWrapper = ...`). */
  typed: boolean;
  /** The render is assigned later rather than in the declaration (`wrapper = mount(...)` in a `beforeEach`). */
  assigned: boolean;
  /** The statement declares more than this one variable. */
  shared: boolean;
  /** The declaration is exported. */
  exported: boolean;
}

/** One `mount(...)`, `shallow(...)` or `render(...)` call. */
export interface RenderCall {
  node: SgNode;
  api: RenderApi;
  /** The callee as written: `mount`, `attach`, `Enzyme.shallow`. */
  calleeNode: SgNode;
  /** The element argument. */
  elementNode: SgNode | null;
  /** The element's JSX facts, when it is JSX. */
  element: ElementFacts | null;
  /** The options argument (`{ attachTo, context, disableLifecycleMethods }`). */
  optionsNode: SgNode | null;
  /** The option keys, when the options are an object literal. */
  options: string[] | null;
  /** The call has type arguments (`mount<Props>(...)`) or an optional call. */
  typeArguments: boolean;
  binding: WrapperBinding | null;
  index: number;
}

export type MethodCategory = "traversal" | "read" | "action" | "implementation" | "iteration" | "unknown";

/** Enzyme 3 wrapper methods (ShallowWrapper and ReactWrapper), by what they do. */
export const METHODS: Record<string, MethodCategory> = Object.assign(
  Object.create(null),
  Object.fromEntries(
    [
      ["traversal", "find findWhere filter filterWhere not children childAt parent parents closest at first last slice hostNodes dive shallow wrap getWrappingComponent renderProp"],
      ["read", "text html props prop exists length hasClass is isEmpty isEmptyRender name type key debug matchesElement contains containsMatchingElement containsAllMatchingElements containsAnyMatchingElements equals getDOMNode getElement getElements get someWhere everyWhere some every render"],
      ["action", "simulate simulateError setProps update unmount mount invoke detach tap"],
      ["implementation", "state setState instance context setContext getNode getNodes"],
      ["iteration", "map forEach reduce reduceRight flatMap"],
    ].flatMap(([category, names]) => names.split(" ").map((n) => [n, category])),
  ),
);

/** Methods whose first argument is a selector (`exists` and `is` too; `hasClass` takes a class name). */
export const SELECTOR_METHODS = new Set(["find", "filter", "not", "closest", "children", "parents", "is", "exists", "some", "every"]);

/** One step of a wrapper chain: a call (`find('p')`) or a property read (`length`). */
export interface WrapperStep {
  method: string;
  category: MethodCategory;
  /** The call, or the member expression for a property read. */
  node: SgNode;
  /** The member expression `x.method`. */
  memberNode: SgNode;
  call: boolean;
  args: SgNode[];
  /** The parsed selector argument of selector methods. */
  selector: Selector | null;
  /** `simulate`: the event name when it is a string literal. */
  event: string | null;
}

/** One reference to a wrapper and the chain that follows it. */
export interface WrapperUse {
  /** The identifier. */
  ref: SgNode;
  /** The outermost node of the chain (the ref itself when no chain follows). */
  node: SgNode;
  steps: WrapperStep[];
  /** The chain stops at something the model doesn't read: optional chaining, a computed member, type arguments, a call of the chain's value. */
  opaque: boolean;
  /** The reference is not the object of a member expression: passed, returned, assigned, spread. */
  escapes: boolean;
  /** The reference is the target of an assignment (`wrapper = mount(...)`). */
  written: boolean;
  /** The render this use reads, by index into the file's renders (the latest assignment before it, for `let` wrappers). */
  render: number | null;
}

/** The JSX facts of an element, or null when `node` isn't JSX. */
export function elementFacts(node: SgNode | null | undefined): ElementFacts | null {
  const el = unwrap(node);
  if (!el || !["jsx_element", "jsx_self_closing_element", "jsx_fragment"].includes(el.kind())) return null;
  const opening = el.kind() === "jsx_element" ? named(el).find((c) => c.kind() === "jsx_opening_element") : el;
  const nameOf = (n: SgNode | null | undefined) => n?.field("name")?.text() ?? null;
  const name = el.kind() === "jsx_fragment" ? null : nameOf(opening);
  const facts: ElementFacts = { name, host: !!name && /^[a-z][a-z0-9]*$/.test(name), hostOnly: true, components: [], attributes: [], handlers: [], spreads: false, dynamicChildren: false };
  for (const part of walk(el)) {
    const kind = part.kind();
    if (kind === "jsx_opening_element" || kind === "jsx_self_closing_element") {
      const tag = nameOf(part);
      if (!tag || !/^[a-z][a-z0-9]*$/.test(tag)) {
        facts.hostOnly = false;
        if (tag && !/^[a-z]/.test(tag) && !facts.components.includes(tag)) facts.components.push(tag);
      }
    } else if (kind === "jsx_fragment") facts.hostOnly = false;
    else if (kind === "jsx_attribute") {
      const attr = named(part)[0]?.text() ?? "";
      if (!facts.attributes.includes(attr)) facts.attributes.push(attr);
      if (/^on[A-Z]/.test(attr) && !facts.handlers.includes(attr)) facts.handlers.push(attr);
    } else if (kind === "jsx_expression") {
      const inner = named(part);
      if (inner.some((n) => n.kind() === "spread_element")) facts.spreads = true;
      else if (part.parent()?.kind() !== "jsx_attribute" && inner.some((n) => !["string", "number", "true", "false", "null"].includes(n.kind()))) facts.dynamicChildren = true;
    }
  }
  return facts;
}

function bindingOfRender(call: SgNode): WrapperBinding | null {
  const parent = call.parent();
  if (parent?.kind() === "variable_declarator" && same(unwrap(parent.field("value")), call) && parent.field("name")?.kind() === "identifier") {
    const statement = parent.parent()!;
    return {
      nameNode: parent.field("name")!,
      declarator: parent,
      statement,
      declarationKind: (statement.children().find((c) => ["const", "let", "var"].includes(c.kind()))?.kind() ?? "var") as WrapperBinding["declarationKind"],
      typed: !!parent.field("type"),
      assigned: false,
      shared: named(statement).filter((d) => d.kind() === "variable_declarator").length > 1,
      exported: statement.parent()?.kind() === "export_statement",
    };
  }
  if (parent?.kind() === "assignment_expression" && same(unwrap(parent.field("right")), call) && parent.field("left")?.kind() === "identifier") {
    const name = definitionOf(parent.field("left")!);
    const declarator = name?.parent();
    if (!name || declarator?.kind() !== "variable_declarator" || !same(declarator.field("name"), name)) return null;
    const statement = declarator.parent()!;
    return {
      nameNode: name,
      declarator,
      statement,
      declarationKind: (statement.children().find((c) => ["const", "let", "var"].includes(c.kind()))?.kind() ?? "var") as WrapperBinding["declarationKind"],
      typed: !!declarator.field("type"),
      assigned: true,
      shared: named(statement).filter((d) => d.kind() === "variable_declarator").length > 1,
      exported: statement.parent()?.kind() === "export_statement",
    };
  }
  return null;
}

/** The renders in `root`'s subtree, in source order. */
export function findRendersIn(root: SgNode, imports: Import[]): RenderCall[] {
  const out: RenderCall[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    const api = exportOf(callee, imports);
    if (!api || !RENDERERS.has(api)) continue;
    const args = callArgs(call);
    const entries = args[1] ? objectEntries(args[1]) : null;
    out.push({
      node: call,
      api: api as RenderApi,
      calleeNode: callee!,
      elementNode: args[0] ?? null,
      element: elementFacts(args[0]),
      optionsNode: args[1] ?? null,
      options: entries ? entries.map((e) => e.key) : null,
      typeArguments: call.children().some((c) => c.kind() === "type_arguments" || c.kind() === "optional_chain"),
      binding: bindingOfRender(call),
      index: out.length,
    });
  }
  return out;
}

function readStep(member: SgNode): { step: WrapperStep; next: SgNode } | null {
  if (member.children().some((c) => c.kind() === "optional_chain")) return null;
  const prop = member.field("property");
  if (prop?.kind() !== "property_identifier") return null;
  const method = prop.text();
  const parent = member.parent();
  const call = parent?.kind() === "call_expression" && same(parent.field("function"), member) && !parent.children().some((c) => c.kind() === "type_arguments" || c.kind() === "optional_chain");
  const node = call ? parent! : member;
  const args = call ? callArgs(parent!) : [];
  const selector = call && SELECTOR_METHODS.has(method) && args[0] ? parseSelector(args[0]) : null;
  return {
    step: { method, category: METHODS[method] ?? "unknown", node, memberNode: member, call, args, selector, event: method === "simulate" ? stringValue(args[0]) : null },
    next: node,
  };
}

/** The chain of steps that follows an expression evaluating to a wrapper: `w.find('p').first().text()`. */
export function chainFrom(ref: SgNode): { node: SgNode; steps: WrapperStep[]; opaque: boolean } {
  const steps: WrapperStep[] = [];
  let current = ref;
  let opaque = false;
  for (;;) {
    const parent = current.parent();
    if (parent?.kind() !== "member_expression" || !same(parent.field("object"), current)) {
      if (parent?.kind() === "call_expression" && same(parent.field("function"), current) && steps.length) opaque = true;
      if (parent?.kind() === "subscript_expression" && same(parent.field("object"), current)) opaque = true;
      break;
    }
    const read = readStep(parent);
    if (!read) {
      opaque = true;
      break;
    }
    steps.push(read.step);
    // A read's value isn't a wrapper: stop after it.
    if (!["traversal", "action"].includes(read.step.category) || !read.step.call) {
      current = read.next;
      break;
    }
    current = read.next;
  }
  return { node: current, steps, opaque };
}

/**
 * Every reference to a render's wrapper variable, with its chain. For a
 * wrapper assigned in a hook (`let wrapper; beforeEach(() => { wrapper = mount(...) })`),
 * the uses of every assignment's variable.
 */
export function findWrapperUsesIn(renders: RenderCall[], within?: SgNode): WrapperUse[] {
  const out: WrapperUse[] = [];
  const seen = new Set<number>();
  for (const render of renders) {
    const binding = render.binding;
    if (!binding || seen.has(binding.nameNode.range().start.index)) continue;
    seen.add(binding.nameNode.range().start.index);
    const writers = renders.filter((r) => r.binding && same(r.binding.nameNode, binding.nameNode));
    for (const ref of referencesOf(binding.nameNode, within)) {
      const parent = ref.parent();
      const written = parent?.kind() === "assignment_expression" && same(parent.field("left"), ref);
      const before = writers.filter((w) => w.node.range().start.index < ref.range().start.index);
      const chain = written ? { node: ref, steps: [], opaque: false } : chainFrom(ref);
      out.push({
        ref,
        node: chain.node,
        steps: chain.steps,
        opaque: chain.opaque,
        escapes: !written && (parent?.kind() !== "member_expression" || !same(parent.field("object"), ref)),
        written,
        render: (before.at(-1) ?? writers[0])?.index ?? null,
      });
    }
  }
  return out.sort((a, b) => a.ref.range().start.index - b.ref.range().start.index);
}

/** Whether a node is inside a function body (not at a module's top level). */
export function inFunction(node: SgNode): boolean {
  return node.ancestors().some((a) => FUNCTION_KINDS.has(a.kind()));
}
