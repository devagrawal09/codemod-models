import type { SgNode } from "codemod/ast-grep";
import { apiOf, args, declaratorOf, findApiCalls, importTable, isApi, isZustandModule, paramsOf, unquote, usesOf } from "./bindings.ts";

/** Calls that make a store. `create` and `createWithEqualityFn` give a hook bound to it. */
export const STORE_CREATORS = ["create", "createStore", "createWithEqualityFn"] as const;
export type StoreApi = (typeof STORE_CREATORS)[number];

/** A middleware wrapping a store's state creator: `persist(fn, { name })`. */
export interface Middleware {
  /** The middleware call. */
  node: SgNode;
  /** Its name: `persist`, `devtools`, `immer`, or the callee's text for one not from Zustand. */
  name: string;
  /** Whether it comes from Zustand (`zustand/middleware`, `zustand/middleware/immer`). */
  isZustand: boolean;
  /** Its options argument (`{ name: "bears" }`), or null. */
  optionsNode: SgNode | null;
}

/** A store: one call of `create`, `createStore` or `createWithEqualityFn`. */
export interface Store {
  /** The call whose result is the store (the outer call of curried `create<T>()(...)`). */
  node: SgNode;
  api: StoreApi;
  /** Whether the result is a hook (`useBear()`) as well as a store API. */
  bound: boolean;
  /** Whether it is written `create<T>()(...)`. */
  curried: boolean;
  /** The state type argument (`T` in `create<T>()`), or null. */
  typeNode: SgNode | null;
  /** The name it is assigned to (`useBear`), or null. */
  nameNode: SgNode | null;
  /** Middlewares, outermost first. */
  middlewares: Middleware[];
  /** The function that builds the state (`(set, get) => ({ ... })`); for `combine`, the actions function. */
  creatorNode: SgNode | null;
  /** The creator's `set`, `get` and store parameters, or null. */
  setNode: SgNode | null;
  getNode: SgNode | null;
  storeParamNode: SgNode | null;
  /** The object literals that make up the initial state: the creator's result, and `combine`'s first argument. */
  stateNodes: SgNode[];
}

const MIDDLEWARE_ARG: Record<string, number> = { combine: 1 };

function unwrap(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current && (current.is("parenthesized_expression") || current.is("as_expression") || current.is("satisfies_expression") || current.is("non_null_expression"))) {
    current = current.children().find((c) => c.isNamed()) ?? null;
  }
  return current;
}

function isFunction(node: SgNode | null | undefined): boolean {
  return !!node && (node.is("arrow_function") || node.is("function_expression") || node.is("function_declaration"));
}

/** A function a name or expression stands for, through `const fn = ...` in any workspace file. */
function functionAt(node: SgNode | null | undefined): SgNode | null {
  const value = unwrap(node);
  if (value && isFunction(value)) return value;
  if (value?.is("identifier")) {
    const declarator = declaratorOf(value);
    const init = unwrap(declarator?.field("value"));
    if (init && isFunction(init)) return init;
  }
  return null;
}

/** The object literal a function returns: `() => ({ ... })` or `return { ... }` at its top level. */
export function returnedObject(fn: SgNode): SgNode | null {
  const body = fn.field("body");
  const direct = unwrap(body);
  if (direct?.is("object")) return direct;
  if (!body?.is("statement_block")) return null;
  for (const statement of body.children()) {
    if (!statement.is("return_statement")) continue;
    const value = unwrap(statement.children().find((c) => c.isNamed()));
    return value?.is("object") ? value : null;
  }
  return null;
}

function storeFromCall(call: SgNode, api: StoreApi): Store {
  const typeArgs = call.field("type_arguments");
  const curried = args(call).length === 0 && !!call.parent()?.is("call_expression") && call.parent()!.field("function")?.key() === call.key();
  const node = curried ? call.parent()! : call;
  const middlewares: Middleware[] = [];
  let stateNodes: SgNode[] = [];
  let initializer = unwrap(args(node)[0]);
  while (initializer?.is("call_expression")) {
    const callee = initializer.field("function");
    const ref = apiOf(callee);
    const name = ref?.name ?? callee?.text() ?? "";
    const callArgs = args(initializer);
    const at = MIDDLEWARE_ARG[name] ?? 0;
    if (name === "combine") {
      const initial = unwrap(callArgs[0]);
      if (initial?.is("object")) stateNodes.push(initial);
    }
    middlewares.push({ node: initializer, name, isZustand: !!ref, optionsNode: name === "combine" ? null : callArgs[at + 1] ?? null });
    if (name === "redux") {
      const initial = unwrap(callArgs[1]);
      if (initial?.is("object")) stateNodes.push(initial);
      initializer = null;
      break;
    }
    initializer = unwrap(callArgs[at]);
  }
  const creator = functionAt(initializer);
  const [setNode, getNode, storeParamNode] = creator ? paramsOf(creator) : [];
  const result = creator ? returnedObject(creator) : null;
  if (result) stateNodes = [...stateNodes, result];
  const declarator = node.parent()?.is("variable_declarator") ? node.parent() : null;
  const name = declarator?.field("name");
  return {
    node,
    api,
    bound: api !== "createStore",
    curried,
    typeNode: typeArgs?.children().find((c) => c.isNamed()) ?? null,
    nameNode: name?.is("identifier") ? name : null,
    middlewares,
    creatorNode: creator,
    setNode: setNode ?? null,
    getNode: getNode ?? null,
    storeParamNode: storeParamNode ?? null,
    stateNodes,
  };
}

/** Stores made in `node`'s subtree. */
export function findStores(node: SgNode): Store[] {
  const out: Store[] = [];
  for (const { node: call, api } of findApiCalls(node, STORE_CREATORS)) {
    // The inner call of `create<T>()(...)` is found too; skip the outer one if it matched.
    if (out.some((s) => s.node.key() === call.key())) continue;
    out.push(storeFromCall(call, api.name as StoreApi));
  }
  return out;
}

/** The store `node` (a hook or store API name, or its call) refers to, in any workspace file, or null. */
export function storeOf(node: SgNode): Store | null {
  const target = unwrap(node);
  if (!target) return null;
  if (target.is("call_expression")) {
    const callee = target.field("function");
    const ref = apiOf(callee);
    if (ref && (STORE_CREATORS as readonly string[]).includes(ref.name)) return storeFromCall(target, ref.name as StoreApi);
    // The outer call of a curried create<T>()(...).
    if (callee?.is("call_expression")) {
      const inner = apiOf(callee.field("function"));
      if (inner && (STORE_CREATORS as readonly string[]).includes(inner.name)) return storeFromCall(callee, inner.name as StoreApi);
    }
    return null;
  }
  if (!target.is("identifier")) return null;
  const value = declaratorOf(target)?.field("value");
  return value ? storeOf(value) : null;
}

/** A store's initial state, by key. */
export interface State {
  /** Keys whose value is data: `{ bears: 0 }`. */
  fields: Map<string, SgNode>;
  /** Keys whose value is a function: `{ increase: (by) => set(...) }`. */
  actions: Map<string, SgNode>;
}

function keyText(key: SgNode | null): string | null {
  if (!key) return null;
  if (key.is("property_identifier") || key.is("identifier")) return key.text();
  if (key.is("string")) return unquote(key.text());
  return null;
}

function readObject(object: SgNode, state: State, seen: Set<string>): void {
  if (seen.has(object.key())) return;
  seen.add(object.key());
  for (const member of object.children()) {
    if (member.is("pair")) {
      const key = keyText(member.field("key"));
      const value = unwrap(member.field("value"));
      if (!key || !value) continue;
      (isFunction(value) ? state.actions : state.fields).set(key, value);
    } else if (member.is("method_definition")) {
      const key = keyText(member.field("name"));
      if (key) state.actions.set(key, member);
    } else if (member.is("shorthand_property_identifier")) {
      const fn = functionAt(member);
      (fn ? state.actions : state.fields).set(member.text(), fn ?? member);
    } else if (member.is("spread_element")) {
      // Slices: `...createBearSlice(...a)` or `...initialState`.
      const value = unwrap(member.children().find((c) => c.isNamed()));
      const fn = value?.is("call_expression") ? functionAt(value.field("function")) : null;
      const spread = fn ? returnedObject(fn) : value?.is("identifier") ? unwrap(declaratorOf(value)?.field("value")) : null;
      if (spread?.is("object")) readObject(spread, state, seen);
    }
  }
}

/** A store's initial state: its fields and actions, through `combine` and spread slices. */
export function stateOf(store: Store): State {
  const state: State = { fields: new Map(), actions: new Map() };
  const seen = new Set<string>();
  for (const object of store.stateNodes) readObject(object, state, seen);
  return state;
}

/** How a selector's result compares between renders. Without `useShallow` or an equality function, a `container` or `computed` result re-renders forever. */
export type SelectorResult =
  /** A value from the state (`s.bears`, `s.a + s.b`): stable while the state is. */
  | "value"
  /** A new object or array of state values (`{ a: s.a }`, `s.xs.filter(f)`): shallow-equal while the state is. */
  | "container"
  /** New values every call (`s.xs.map((x) => ({ ...x }))`, a function): never equal. */
  | "computed"
  /** A call the model can't see into. */
  | "unknown";

/** A read of a store through its hook or `useStore`. */
export interface Selector {
  /** The hook call: `useBear(s => s.bears)`, `useStore(api, s => s.bears)`. */
  node: SgNode;
  api: "hook" | "useStore" | "useStoreWithEqualityFn";
  /** The store it reads, or null when it is made outside the workspace. */
  store: Store | null;
  /** The bound hook (`useBear`) or the store argument of `useStore`. */
  storeNode: SgNode;
  /** The selector function, unwrapped from `useShallow`, or null for the whole state. */
  selectorNode: SgNode | null;
  /** The `useShallow(...)` call around the selector, or null. */
  useShallowNode: SgNode | null;
  /** The equality function argument (`useStoreWithEqualityFn`, or a `createWithEqualityFn` hook), or null. */
  equalityFnNode: SgNode | null;
  /** `shallow` from Zustand, any other function, or none. */
  equality: "shallow" | "custom" | null;
  /** State keys the selector reads, or null when it reads the whole state. */
  keys: string[] | null;
  result: SelectorResult;
}

const CONTAINER_METHODS = new Set(["filter", "slice", "concat", "flat", "toSorted", "toReversed", "toSpliced", "keys", "values", "entries"]);
const COMPUTED_METHODS = new Set(["map", "flatMap", "reduce", "reduceRight"]);

function resultOf(expression: SgNode | null): SelectorResult {
  const node = unwrap(expression);
  if (!node) return "value";
  if (node.is("object") || node.is("array")) return "container";
  if (isFunction(node) || node.is("new_expression") || node.is("class")) return "computed";
  if (node.is("ternary_expression")) {
    const results = [resultOf(node.field("consequence")), resultOf(node.field("alternative"))];
    for (const r of ["computed", "unknown", "container"] as const) if (results.includes(r)) return r;
    return "value";
  }
  if (node.is("call_expression")) {
    const callee = node.field("function");
    const method = callee?.is("member_expression") ? callee.field("property")?.text() : null;
    if (method && COMPUTED_METHODS.has(method)) return "computed";
    if (method && CONTAINER_METHODS.has(method)) return "container";
    return "unknown";
  }
  return "value";
}

function selectorBody(fn: SgNode): SgNode | null {
  const body = fn.field("body");
  if (!body?.is("statement_block")) return body;
  const returns = body.findAll({ rule: { kind: "return_statement" } }).filter((r) => r.ancestors().find((a) => isFunction(a))?.key() === fn.key());
  return returns.length === 1 ? (returns[0]!.children().find((c) => c.isNamed()) ?? null) : null;
}

function keysRead(fn: SgNode): string[] | null {
  const [param] = paramsOf(fn);
  if (!param) return [];
  if (param.is("object_pattern")) {
    const keys: string[] = [];
    for (const member of param.children()) {
      if (member.is("shorthand_property_identifier_pattern")) keys.push(member.text());
      else if (member.is("pair_pattern")) {
        const key = keyText(member.field("key"));
        if (key) keys.push(key);
      } else if (member.is("rest_pattern")) return null;
    }
    return keys;
  }
  if (!param.is("identifier")) return null;
  const keys = new Set<string>();
  for (const use of usesOf(param)) {
    const parent = use.parent();
    if (parent?.is("member_expression") && parent.field("object")?.key() === use.key()) {
      keys.add(parent.field("property")!.text());
    } else if (parent?.is("subscript_expression") && parent.field("object")?.key() === use.key() && parent.field("index")?.is("string")) {
      keys.add(unquote(parent.field("index")!.text()));
    } else return null;
  }
  return [...keys].sort();
}

/** Whether the call takes an equality function after the selector: only `createWithEqualityFn` hooks and `useStoreWithEqualityFn` do. */
function takesEqualityFn(api: Selector["api"], store: Store | null): boolean {
  if (api === "useStoreWithEqualityFn") return true;
  // A hook from outside the workspace given a second argument can only be a createWithEqualityFn one.
  return api === "hook" && (!store || store.api === "createWithEqualityFn");
}

function selectorFrom(call: SgNode, api: Selector["api"], storeNode: SgNode, rest: SgNode[]): Selector {
  const store = storeOf(storeNode);
  const [rawSelector, secondArg] = rest;
  const equalityFnNode = takesEqualityFn(api, store) ? secondArg : undefined;
  let selector = unwrap(rawSelector);
  let useShallowNode: SgNode | null = null;
  if (selector?.is("call_expression") && isApi(selector.field("function"), "useShallow")) {
    useShallowNode = selector;
    selector = unwrap(args(selector)[0]);
  }
  const fn = functionAt(selector);
  const equality = !equalityFnNode ? null : isApi(equalityFnNode, "shallow") ? "shallow" : "custom";
  return {
    node: call,
    api,
    store,
    storeNode,
    selectorNode: selector ?? null,
    useShallowNode,
    equalityFnNode: equalityFnNode ?? null,
    equality,
    keys: fn ? keysRead(fn) : selector ? null : null,
    result: fn ? resultOf(selectorBody(fn)) : selector ? "unknown" : "value",
  };
}

/** Local names in `node`'s file that may be store hooks: imported from the workspace, or assigned a store here. */
function hookCandidates(node: SgNode): Set<string> {
  const out = new Set<string>();
  for (const [local, entry] of importTable(node)) if (!isZustandModule(entry.module) && !entry.module.startsWith("node:")) out.add(local);
  for (const store of findStores(node.getRoot().root())) if (store.bound && store.nameNode) out.add(store.nameNode.text());
  return out;
}

/** Reads of a store in `node`'s subtree: bound hook calls (`useBear(s => s.bears)`), `useStore` and `useStoreWithEqualityFn`. */
export function findSelectors(node: SgNode): Selector[] {
  const out: Selector[] = [];
  for (const { node: call, api } of findApiCalls(node, ["useStore", "useStoreWithEqualityFn"])) {
    const [storeNode, ...rest] = args(call);
    if (storeNode) out.push(selectorFrom(call, api.name as Selector["api"], storeNode, rest));
  }
  const candidates = hookCandidates(node);
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee?.is("identifier") || !candidates.has(callee.text())) continue;
    const store = storeOf(callee);
    if (store?.bound) out.push(selectorFrom(call, "hook", callee, args(call)));
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** A use of a store's API outside React: `useBear.getState()`, `store.setState(...)`. */
export interface StoreAccess {
  /** The method call. */
  node: SgNode;
  kind: "getState" | "setState" | "subscribe" | "getInitialState";
  store: Store;
}

const ACCESS_KINDS = new Set(["getState", "setState", "subscribe", "getInitialState"]);

/** Calls of a store's API methods in `node`'s subtree, on stores made in the workspace. */
export function findStoreAccess(node: SgNode): StoreAccess[] {
  const candidates = hookCandidates(node);
  for (const store of findStores(node.getRoot().root())) if (store.nameNode) candidates.add(store.nameNode.text());
  const out: StoreAccess[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee?.is("member_expression")) continue;
    const object = callee.field("object");
    const method = callee.field("property")?.text() ?? "";
    if (!object?.is("identifier") || !candidates.has(object.text()) || !ACCESS_KINDS.has(method)) continue;
    const store = storeOf(object);
    if (store) out.push({ node: call, kind: method as StoreAccess["kind"], store });
  }
  return out;
}

/** A call of a store's `set` inside its creator. */
export interface Write {
  node: SgNode;
  /** The keys it writes, or null when the model can't tell (`set(next)`). */
  keys: string[] | null;
  /** Whether it replaces the whole state (`set(state, true)`). */
  replace: boolean;
}

function keysWritten(argument: SgNode | null | undefined): string[] | null {
  const value = unwrap(argument);
  if (!value) return null;
  if (value.is("object")) {
    const keys: string[] = [];
    for (const member of value.children()) {
      if (member.is("pair")) {
        const key = keyText(member.field("key"));
        if (!key) return null;
        keys.push(key);
      } else if (member.is("shorthand_property_identifier") || member.is("method_definition")) {
        keys.push(member.is("method_definition") ? member.field("name")!.text() : member.text());
      } else if (member.is("spread_element")) continue; // `...state` keeps keys, writes none
    }
    return keys;
  }
  if (!isFunction(value)) return null;
  const returned = returnedObject(value);
  if (returned) return keysWritten(returned);
  // immer: `set((state) => { state.bears += 1 })`
  const [draft] = paramsOf(value);
  if (!draft?.is("identifier")) return null;
  const keys = new Set<string>();
  for (const use of usesOf(draft)) {
    const member = use.parent();
    if (!member?.is("member_expression") || member.field("object")?.key() !== use.key()) continue;
    const top = member.parent();
    const assigned = (top?.is("assignment_expression") || top?.is("augmented_assignment_expression")) && top.field("left")?.key() === member.key();
    const updated = top?.is("update_expression");
    if (assigned || updated || top?.is("member_expression")) keys.add(member.field("property")!.text());
  }
  return keys.size ? [...keys].sort() : null;
}

/** Calls of `set` inside a store's creator, with the keys each writes. */
export function findWrites(store: Store): Write[] {
  if (!store.setNode?.is("identifier")) return [];
  const out: Write[] = [];
  for (const use of usesOf(store.setNode)) {
    const call = use.parent();
    if (!call?.is("call_expression") || call.field("function")?.key() !== use.key()) continue;
    const [argument, replaceArg] = args(call);
    out.push({ node: call, keys: keysWritten(argument), replace: replaceArg?.text() === "true" });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}
