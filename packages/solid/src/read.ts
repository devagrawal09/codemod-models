import type { SgNode } from "codemod/ast-grep";
import {
  apiOf,
  args,
  attributesOf,
  attributeValue,
  childFunctionOf,
  findApiCalls,
  findApiElements,
  paramsOf,
  tagNameOf,
  usesOf,
  type ApiRef,
} from "./bindings.ts";

// ---- Reactive state --------------------------------------------------------

export type StateKind =
  | "signal"
  | "memo"
  | "store"
  | "resource"
  | "selector"
  | "deferred"
  | "projection"
  | "optimistic"
  | "optimisticStore"
  | "mutable";

const STATE_APIS: Record<string, StateKind> = {
  createSignal: "signal",
  createMemo: "memo",
  createStore: "store",
  createResource: "resource",
  createSelector: "selector",
  createDeferred: "deferred",
  createProjection: "projection",
  createOptimistic: "optimistic",
  createOptimisticStore: "optimisticStore",
  createMutable: "mutable",
};

/** A piece of reactive state: `const [count, setCount] = createSignal(0)`. */
export interface State {
  /** The creating call. */
  node: SgNode;
  kind: StateKind;
  /** The Solid export called: `createSignal`. */
  api: string;
  /** The declarator, or null when the call's result isn't declared (`return createSignal(0)`). */
  declaratorNode: SgNode | null;
  /** The name that reads it: `count` (the whole value for a memo, store or mutable). */
  getterNode: SgNode | null;
  /** The setter's name: `setCount`, or null (memos, unnamed setters). */
  setterNode: SgNode | null;
  /** Resource actions pattern (`{ refetch, mutate }`), or null. */
  actionsNode: SgNode | null;
  /** The call's arguments, in order. */
  argumentNodes: SgNode[];
}

/** Every piece of Solid reactive state created in `node`'s subtree. */
export function findState(node: SgNode): State[] {
  return findApiCalls(node, Object.keys(STATE_APIS)).map(({ node: call, api }) => stateFromCall(call, api));
}

/** The state `node` creates or names: the creating call, or a use of its getter or setter. */
export function stateOf(node: SgNode): State | null {
  if (node.is("call_expression")) {
    const api = apiOf(node.field("function"));
    return api && api.name in STATE_APIS ? stateFromCall(node, api) : null;
  }
  const declarator = declaratorOfName(node);
  const value = declarator?.field("value");
  if (!value?.is("call_expression")) return null;
  const api = apiOf(value.field("function"));
  return api && api.name in STATE_APIS ? stateFromCall(value, api) : null;
}

function stateFromCall(call: SgNode, api: ApiRef): State {
  const parent = call.parent();
  const declarator = parent?.is("variable_declarator") ? parent : null;
  const pattern = declarator?.field("name") ?? null;
  let getterNode: SgNode | null = null;
  let setterNode: SgNode | null = null;
  let actionsNode: SgNode | null = null;
  if (pattern?.is("identifier")) getterNode = pattern;
  else if (pattern?.is("array_pattern")) {
    const items = pattern.children().filter((n) => n.isNamed());
    getterNode = items[0]?.is("identifier") ? items[0] : null;
    const second = items[1] ?? null;
    if (second?.is("identifier")) setterNode = second;
    else if (second) actionsNode = second;
  }
  return {
    node: call,
    kind: STATE_APIS[api.name]!,
    api: api.name,
    declaratorNode: declarator,
    getterNode,
    setterNode,
    actionsNode,
    argumentNodes: args(call),
  };
}

/** The declarator whose pattern declares `node` (an identifier, as declared or as used). */
function declaratorOfName(node: SgNode): SgNode | null {
  const declared = node.ancestors().find((n) => n.is("variable_declarator"));
  if (declared && declared.field("name")?.contains(node)) return declared;
  // A use: find the declaration by the analysis.
  for (const candidate of node.getRoot().root().findAll({ rule: { kind: "variable_declarator" } })) {
    const pattern = candidate.field("name");
    if (!pattern) continue;
    const names = pattern.is("identifier") ? [pattern] : pattern.findAll({ rule: { kind: "identifier" } });
    for (const name of names) {
      if (name.text() !== node.text()) continue;
      try {
        if (usesOf(name).some((use) => use.key() === node.key())) return candidate;
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Where a piece of state is read or written. */
export interface StateUse {
  node: SgNode;
  /** `read`: `count()`; `write`: `setCount(1)`; `pass`: the getter or setter itself passed on (`<C value={count} />`). */
  kind: "read" | "write" | "pass";
}

/** Every read, write and pass-along of `state`, across files when the analysis sees the workspace. */
export function usesOfState(state: State): StateUse[] {
  const out: StateUse[] = [];
  const classify = (name: SgNode | null, callKind: "read" | "write") => {
    if (!name) return;
    for (const use of usesOf(name)) {
      const parent = use.parent();
      if (parent?.is("call_expression") && parent.field("function")?.key() === use.key()) {
        out.push({ node: parent, kind: callKind });
      } else if (parent?.is("member_expression") && parent.field("object")?.key() === use.key()) {
        // A store or resource property read: store.user, data.loading.
        out.push({ node: parent, kind: "read" });
      } else {
        out.push({ node: use, kind: "pass" });
      }
    }
  };
  classify(state.getterNode, "read");
  classify(state.setterNode, "write");
  return out;
}

// ---- Effects and lifecycle ----------------------------------------------------

const EFFECT_APIS = ["createEffect", "createRenderEffect", "createComputed", "createTrackedEffect", "createReaction"];

/** An effect: `createEffect(compute, apply?, options?)`. */
export interface Effect {
  node: SgNode;
  api: string;
  /** The first argument: 1.x's single function, 2.0's compute. */
  computeNode: SgNode | null;
  /** 2.0's apply (second argument when it is a function), else null. */
  applyNode: SgNode | null;
  /** 1.x's `on(deps, fn)` wrapper as the only argument, or null. */
  onNode: SgNode | null;
  /** The options or initial value argument, or null. */
  optionsNode: SgNode | null;
}

export function findEffects(node: SgNode): Effect[] {
  return findApiCalls(node, EFFECT_APIS).map(({ node: call, api }) => {
    const [first = null, second = null, third = null] = args(call);
    const isFn = (n: SgNode | null) => !!n && (n.is("arrow_function") || n.is("function_expression") || n.is("identifier") || n.is("member_expression"));
    const onNode = first?.is("call_expression") && apiOf(first.field("function"))?.name === "on" ? first : null;
    const applyNode = second && isFn(second) && !second.is("object") ? second : null;
    return {
      node: call,
      api: api.name,
      computeNode: first,
      applyNode,
      onNode,
      optionsNode: applyNode ? third : second,
    };
  });
}

const LIFECYCLE_APIS = ["onMount", "onCleanup", "onSettled", "onFlush", "onError", "catchError"];

/** A lifecycle callback: `onMount(fn)`, `onCleanup(fn)`, `onSettled(fn)`. */
export interface Lifecycle {
  node: SgNode;
  api: string;
  callbackNode: SgNode | null;
}

export function findLifecycle(node: SgNode): Lifecycle[] {
  return findApiCalls(node, LIFECYCLE_APIS).map(({ node: call, api }) => ({
    node: call,
    api: api.name,
    callbackNode: args(call)[0] ?? null,
  }));
}

// ---- Components and props -------------------------------------------------

/** A component: a function with a capitalized name that returns JSX. */
export interface Component {
  /** The function (declaration, arrow or function expression). */
  node: SgNode;
  nameNode: SgNode | null;
  /** The props parameter (an identifier or a destructuring pattern), or null. */
  propsNode: SgNode | null;
  /** Whether props are destructured in the parameter list. */
  destructured: boolean;
}

const FUNCTION_KINDS = { any: [{ kind: "function_declaration" }, { kind: "arrow_function" }, { kind: "function_expression" }] };

export function findComponents(node: SgNode): Component[] {
  const out: Component[] = [];
  for (const fn of node.findAll({ rule: FUNCTION_KINDS })) {
    const component = asComponent(fn);
    if (component) out.push(component);
  }
  return out;
}

/** The component `node` is inside (or is), or null. */
export function componentOf(node: SgNode): Component | null {
  for (const candidate of [node, ...node.ancestors()]) {
    if (candidate.is("function_declaration") || candidate.is("arrow_function") || candidate.is("function_expression")) {
      const component = asComponent(candidate);
      if (component) return component;
    }
  }
  return null;
}

function componentName(fn: SgNode): SgNode | null {
  const own = fn.field("name");
  if (own) return own;
  let parent = fn.parent();
  // const Foo = (props) => ..., const Foo: Component<P> = ..., const Foo = memo(...)
  while (parent && (parent.is("call_expression") || parent.is("arguments") || parent.is("parenthesized_expression"))) {
    parent = parent.parent();
  }
  if (parent?.is("variable_declarator")) {
    const name = parent.field("name");
    return name?.is("identifier") ? name : null;
  }
  return null;
}

function returnsJsx(fn: SgNode): boolean {
  const body = fn.field("body");
  if (!body) return false;
  const jsx = { any: [{ kind: "jsx_element" }, { kind: "jsx_self_closing_element" }] };
  if (!body.is("statement_block")) return body.matches({ rule: { any: [jsx, { has: { ...jsx, stopBy: "end" } }] } } as never);
  // Only returns of this function, not of nested ones.
  return body
    .findAll({ rule: { kind: "return_statement", has: { ...jsx, stopBy: "end" } } })
    .some((ret) => ret.ancestors().find((a) => a.matches({ rule: FUNCTION_KINDS }))?.key() === fn.key());
}

function asComponent(fn: SgNode): Component | null {
  const nameNode = componentName(fn);
  if (!nameNode || !/^[A-Z]/.test(nameNode.text())) return null;
  if (!returnsJsx(fn)) return null;
  const propsNode = paramsOf(fn)[0] ?? null;
  return { node: fn, nameNode, propsNode, destructured: !!propsNode && propsNode.is("object_pattern") };
}

/** A read of one prop inside a component. */
export interface PropRead {
  /** `props.title`, or the destructured name's use. */
  node: SgNode;
  /** The prop's name. */
  name: string;
}

/** Every prop read in `component`: `props.x` member reads, or uses of destructured names. */
export function findPropReads(component: Component): PropRead[] {
  const props = component.propsNode;
  if (!props) return [];
  if (props.is("identifier")) {
    return usesOf(props).flatMap((use): PropRead[] => {
      const parent = use.parent();
      if (parent?.is("member_expression") && parent.field("object")?.key() === use.key()) {
        return [{ node: parent, name: parent.field("property")!.text() }];
      }
      if (parent?.is("subscript_expression") && parent.field("object")?.key() === use.key()) {
        const index = parent.field("index");
        if (index?.is("string")) return [{ node: parent, name: index.text().slice(1, -1) }];
      }
      return [];
    });
  }
  if (props.is("object_pattern")) {
    const out: PropRead[] = [];
    for (const entry of props.children()) {
      if (entry.is("shorthand_property_identifier_pattern")) {
        for (const use of usesOf(entry)) out.push({ node: use, name: entry.text() });
      } else if (entry.is("object_assignment_pattern")) {
        const left = entry.field("left");
        if (left) for (const use of usesOf(left)) out.push({ node: use, name: left.text() });
      } else if (entry.is("pair_pattern")) {
        const key = entry.field("key")?.text();
        const value = entry.field("value");
        const local = value?.is("assignment_pattern") ? value.field("left") : value;
        if (key && local?.is("identifier")) for (const use of usesOf(local)) out.push({ node: use, name: key });
      }
    }
    return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
  }
  return [];
}

// ---- JSX: control flow, context, directives ---------------------------------------

const CONTROL_FLOW = [
  "For",
  "Index",
  "Show",
  "Switch",
  "Match",
  "Suspense",
  "SuspenseList",
  "ErrorBoundary",
  "Loading",
  "Errored",
  "Reveal",
  "Repeat",
  "Dynamic",
  "Portal",
  "NoHydration",
];

/** A Solid control-flow element: `<For each={items()}>{(item) => ...}</For>`. */
export interface ControlFlow {
  node: SgNode;
  api: string;
  /** Attribute value nodes by name (`each`, `when`, `fallback`, `keyed`). */
  attributes: Map<string, SgNode | null>;
  /** The function child, or null. */
  childFunctionNode: SgNode | null;
}

export function findControlFlow(node: SgNode): ControlFlow[] {
  return findApiElements(node, CONTROL_FLOW).map(({ node: element, api }) => {
    const attributes = new Map<string, SgNode | null>();
    for (const [name, attr] of attributesOf(element)) attributes.set(name, attributeValue(attr));
    return { node: element, api: api.name, attributes, childFunctionNode: childFunctionOf(element) };
  });
}

/** A context: `const Theme = createContext("light")`. */
export interface Context {
  node: SgNode;
  nameNode: SgNode | null;
  defaultNode: SgNode | null;
}

export function findContexts(node: SgNode): Context[] {
  return findApiCalls(node, ["createContext"]).map(({ node: call }) => {
    const parent = call.parent();
    const name = parent?.is("variable_declarator") ? parent.field("name") : null;
    return { node: call, nameNode: name?.is("identifier") ? name : null, defaultNode: args(call)[0] ?? null };
  });
}

/** Where a context is provided: `<Theme.Provider value>` (1.x) or `<Theme value>` (2.0). */
export interface Provider {
  node: SgNode;
  context: Context;
  /** Whether it is the 1.x `.Provider` form. */
  dotProvider: boolean;
  valueNode: SgNode | null;
}

/** Every provider of `context`, across files when the analysis sees the workspace. */
export function findProviders(context: Context): Provider[] {
  if (!context.nameNode) return [];
  const out: Provider[] = [];
  for (const use of usesOf(context.nameNode)) {
    let name = use;
    let dotProvider = false;
    const parent = use.parent();
    if ((parent?.is("member_expression") || parent?.is("nested_identifier")) && parent.text().endsWith(".Provider")) {
      name = parent;
      dotProvider = true;
    }
    const tag = name.parent();
    if (!tag || !(tag.is("jsx_opening_element") || tag.is("jsx_self_closing_element"))) continue;
    const element = tag.is("jsx_opening_element") ? tag.parent()! : tag;
    if (tagNameOf(element)?.key() !== name.key()) continue;
    const valueAttr = attributesOf(element).get("value");
    out.push({ node: element, context, dotProvider, valueNode: valueAttr ? attributeValue(valueAttr) : null });
  }
  return out;
}

/** A 1.x directive use: `<input use:autofocus />`, `<div use:tooltip={opts} />`. */
export interface DirectiveUse {
  /** The attribute. */
  node: SgNode;
  /** The directive's name: `tooltip`. */
  name: string;
  /** The `{}` value, or null. */
  valueNode: SgNode | null;
}

export function findDirectiveUses(node: SgNode): DirectiveUse[] {
  return node
    .findAll({ rule: { kind: "jsx_attribute", has: { kind: "jsx_namespace_name", regex: "^use:" } } })
    .map((attr) => ({ node: attr, name: attr.child(0)!.text().slice(4), valueNode: attributeValue(attr) }));
}

/** Every use of Solid's `name` (an import, a call, a JSX tag) in `node`'s subtree. */
export function findApiUses(node: SgNode, name: string): ApiRef[] {
  const out: ApiRef[] = [];
  for (const candidate of node.findAll({
    rule: {
      any: [
        { kind: "identifier", regex: `^${name}$` },
        { kind: "jsx_identifier", regex: `^${name}$` },
        { kind: "member_expression", has: { field: "property", regex: `^${name}$` } },
        { kind: "nested_identifier", regex: `\\.${name}$` },
      ],
    },
  })) {
    if (candidate.ancestors().some((a) => a.is("import_statement"))) continue;
    const api = apiOf(candidate);
    if (api?.name === name) out.push(api);
  }
  return out;
}
