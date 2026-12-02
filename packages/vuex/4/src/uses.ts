// Uses of a store: `this.$store` and `$store` (scripts and templates),
// `useStore()`, an imported or local store, the context an action gets,
// and the store a plugin gets. Each use is one API: commit, dispatch, a getter, a state
// path, watch, subscribe, module registration...

import type { SgNode } from "codemod/ast-grep";

import { isSfcRoot } from "./sfc.ts";
import { modulePathOf, isStore, isUseStore, modulesIn, storeOptionsOf, storeTree, type Module } from "./stores.ts";
import {
  argsOf,
  declarationOf,
  fileOf,
  isFunction,
  keyName,
  keyOf,
  lineOf,
  named,
  offsetOf,
  paramsOf,
  possibleStrings,
  programsOf,
  propertyValue,
  resolveValue,
  stringValue,
  unwrap,
} from "./syntax.ts";
import { findDirectives, findInterpolations } from "./template.ts";

export const STORE_METHODS = [
  "commit",
  "dispatch",
  "watch",
  "subscribe",
  "subscribeAction",
  "replaceState",
  "hotUpdate",
  "registerModule",
  "unregisterModule",
  "hasModule",
] as const;
export const CONTEXT_API = ["commit", "dispatch", "state", "getters", "rootState", "rootGetters"] as const;

export type StoreApi = (typeof STORE_METHODS)[number] | "state" | "getters" | "rootState" | "rootGetters";

export interface StoreUse {
  /** The call (`this.$store.commit(...)`), or the read (`this.$store.state.auth.user`, `store.getters.isAdmin`). */
  node: SgNode;
  api: StoreApi;
  /**
   * What the store is reached through: `instance` (`this.$store`, `$store`,
   * `vm.$store`), `useStore` (a `useStore()` result), `store` (a variable
   * or import holding the store),
   * `context` (an action's context), or `plugin` (the store a plugin gets).
   */
  receiver: "instance" | "useStore" | "store" | "context" | "plugin";
  /** `this.$store`, `store`, `context`, or the destructured binding (`commit`). */
  receiverNode: SgNode;
  /** The type committed or dispatched, or the getter read, as written (constants followed); null when it can't be read. */
  type: string | null;
  /** The type with the namespace of the action it is committed from (unless `{ root: true }`). */
  fullType: string | null;
  typeNode: SgNode | null;
  /** Every type it may be: `type`, or each branch of `cond ? A : B` (also through a variable); [] when unknown. */
  types: string[];
  /** The constant the type is written as (`LOGIN`, `types.LOGIN`), or null. */
  constant: string | null;
  payloadNode: SgNode | null;
  /** The third argument (`{ root: true }`), or null. */
  optionsNode: SgNode | null;
  root: boolean;
  /** `commit({ type: "x", ... })`. */
  objectStyle: boolean;
  /** The state keys read (`["auth", "user"]`), or the module path given to registerModule/unregisterModule/hasModule. */
  path: string[];
  /** For a context use: the path of the module whose action it is. */
  module: string[] | null;
  where: "script" | "template";
  file: string;
  line: number;
}

export interface DynamicModule {
  /** `store.registerModule(...)`, `unregisterModule(...)` or `hasModule(...)`. */
  node: SgNode;
  method: "registerModule" | "unregisterModule" | "hasModule";
  /** The module path, or null when it can't be read. */
  path: string[] | null;
  pathNode: SgNode | null;
  /** The module's options (as written), for registerModule. */
  moduleNode: SgNode | null;
  /** `{ preserveState: true }`. */
  preserveState: boolean;
  receiver: StoreUse["receiver"];
  file: string;
  line: number;
}

const METHOD_SET = new Set<string>(STORE_METHODS);
const READS = new Set(["state", "getters"]);

/** Every use of a store under `node` (a file's root, a script, or any node): scripts, templates, actions and plugins. */
export function findStoreUses(node: SgNode): StoreUse[] {
  const out: StoreUse[] = [];
  const seen = new Set<string>();
  const add = (use: StoreUse | null) => {
    if (!use) return;
    const k = keyOf(use.node) + use.api;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(use);
  };
  const top = node.getRoot().root();
  const programs = programsOf(node);
  const plugins = pluginFunctions();
  for (const program of programs) {
    for (const member of program.findAll({ rule: { kind: "member_expression" } })) {
      const prop = member.field("property")?.text() ?? "";
      if (!METHOD_SET.has(prop) && !READS.has(prop)) continue;
      const receiver = receiverKind(member.field("object"), plugins);
      if (receiver) add(useOf(member, prop as StoreApi, receiver, unwrap(member.field("object"))!, "script", null));
    }
    for (const module of modulesInScope(node, program)) {
      for (const action of storeOptionsOf(module.node)?.actions ?? []) {
        if (action.handlerNode && within(node, action.handlerNode)) contextUses(action.handlerNode, module, action.root, add);
      }
    }
  }
  if (isSfcRoot(top) && (node.is("document") || node === top)) {
    const exprs = [...findInterpolations(top).map((i) => i.node), ...findDirectives(top).map((d) => d.node)];
    for (const expr of exprs) {
      if (!expr) continue;
      const nodes = [expr, ...expr.findAll({ rule: { kind: "member_expression" } })];
      for (const member of nodes) {
        if (!member.is("member_expression")) continue;
        const object = unwrap(member.field("object"));
        const prop = member.field("property")?.text() ?? "";
        if (!object?.is("identifier") || object.text() !== "$store") continue;
        if (!METHOD_SET.has(prop) && !READS.has(prop)) continue;
        add(useOf(member, prop as StoreApi, "instance", object, "template", null));
      }
    }
  }
  return out.sort((a, b) => a.line - b.line || offsetOf(a.node) - offsetOf(b.node));
}

function modulesInScope(node: SgNode, program: SgNode): Module[] {
  if (!fileOf(program)) return [];
  return modulesIn(program).filter((m) => within(node, m.node) || within(m.node, node));
}

/** Whether `inner` is inside `outer` (a whole file or block holds everything parsed from it). */
function within(outer: SgNode, inner: SgNode): boolean {
  if (outer.is("document") || outer.is("program")) return true;
  if (outer.getRoot().source() !== inner.getRoot().source()) return false;
  const a = outer.range();
  const b = inner.range();
  return a.start.index <= b.start.index && b.end.index <= a.end.index;
}

/** Every registerModule, unregisterModule and hasModule call under `node`. */
export function findDynamicModules(node: SgNode): DynamicModule[] {
  return findStoreUses(node)
    .filter((u) => u.api === "registerModule" || u.api === "unregisterModule" || u.api === "hasModule")
    .map((u) => {
      const args = argsOf(u.node);
      const options = resolveValue(args[2]);
      return {
        node: u.node,
        method: u.api as DynamicModule["method"],
        path: modulePathOf(args[0]),
        pathNode: args[0] ?? null,
        moduleNode: u.api === "registerModule" ? (args[1] ?? null) : null,
        preserveState: !!unwrap(propertyValue(options?.is("object") ? options : null, "preserveState"))?.is("true"),
        receiver: u.receiver,
        file: u.file,
        line: u.line,
      };
    });
}

/** Keys of the functions passed in some store's `plugins`. */
function pluginFunctions(): Set<string> {
  const keys = new Set<string>();
  for (const module of storeTree()) {
    if (module.registeredBy !== "store") continue;
    for (const plugin of storeOptionsOf(module.node)?.pluginNodes ?? []) {
      const fn = resolveValue(plugin);
      if (fn && isFunction(fn)) keys.add(keyOf(fn));
    }
  }
  return keys;
}

function receiverKind(node: SgNode | null | undefined, plugins: Set<string>, depth = 0): StoreUse["receiver"] | null {
  const n = unwrap(node);
  if (!n || depth > 5) return null;
  if (n.is("member_expression") && n.field("property")?.text() === "$store") return "instance";
  if (n.is("identifier") && n.text() === "$store") return "instance";
  if (isUseStore(n)) return "useStore";
  if (n.is("identifier")) {
    const decl = declarationOf(n);
    if (decl?.kind === "param" && decl.index === 0 && decl.pattern.is("identifier") && plugins.has(keyOf(decl.fn))) return "plugin";
    if (decl?.kind === "variable" && decl.value) {
      const inner = receiverKind(decl.value, plugins, depth + 1);
      if (inner) return inner;
    }
  }
  return isStore(n) ? "store" : null;
}

function useOf(
  member: SgNode,
  api: StoreApi,
  receiver: StoreUse["receiver"],
  receiverNode: SgNode,
  where: StoreUse["where"],
  module: Module | null,
  rootAction = false,
): StoreUse | null {
  const base: StoreUse = {
    node: member,
    api,
    receiver,
    receiverNode,
    type: null,
    fullType: null,
    typeNode: null,
    types: [],
    constant: null,
    payloadNode: null,
    optionsNode: null,
    root: false,
    objectStyle: false,
    path: [],
    module: module ? module.path : null,
    where,
    file: fileOf(member),
    line: lineOf(member),
  };
  if (api === "state" || api === "rootState") {
    const { node, path } = staticChain(member);
    return { ...base, node, path };
  }
  if (api === "getters" || api === "rootGetters") {
    const parent = member.parent();
    if (parent?.is("member_expression") && parent.field("object")?.equals?.(member) !== false && parent.field("object")?.text() === member.text()) {
      const name = parent.field("property")?.text() ?? null;
      return withType({ ...base, node: parent, type: name, typeNode: parent.field("property") }, module, api === "rootGetters");
    }
    if (parent?.is("subscript_expression") && parent.field("object")?.text() === member.text()) {
      const index = parent.field("index");
      const found = stringValue(index);
      return withType({ ...base, node: parent, type: found?.value ?? null, typeNode: index, constant: found?.constant ?? null }, module, api === "rootGetters");
    }
    return base;
  }
  // A method: it must be called.
  const call = member.parent();
  const calls = call?.is("call_expression") && call.field("function")?.text() === member.text();
  if (!calls) return null;
  const used = { ...base, node: call! };
  if (api === "registerModule" || api === "unregisterModule" || api === "hasModule") {
    return { ...used, path: modulePathOf(argsOf(call!)[0]) ?? [] };
  }
  if (api !== "commit" && api !== "dispatch") return used;
  return typed(used, argsOf(call!), module, rootAction);
}

function typed(use: StoreUse, args: SgNode[], module: Module | null, rootAction: boolean): StoreUse {
  const first = unwrap(args[0]);
  let typeNode: SgNode | null = args[0] ?? null;
  let payloadNode: SgNode | null = args[1] ?? null;
  let optionsNode: SgNode | null = args[2] ?? null;
  let objectStyle = false;
  if (first?.is("object")) {
    objectStyle = true;
    typeNode = propertyValue(first, "type");
    payloadNode = first;
    optionsNode = args[1] ?? null;
  }
  const found = stringValue(typeNode);
  const options = resolveValue(optionsNode);
  const root = !!unwrap(propertyValue(options?.is("object") ? options : null, "root"))?.is("true");
  void rootAction;
  return withType({ ...use, typeNode, payloadNode, optionsNode, objectStyle, root, type: found?.value ?? null, types: possibleStrings(typeNode), constant: found?.constant ?? null }, module, root);
}

function withType(use: StoreUse, module: Module | null, root: boolean): StoreUse {
  if (!use.types.length && use.type !== null) use = { ...use, types: [use.type] };
  const fullType = use.type === null ? null : module && !root && use.receiver === "context" ? module.namespace + use.type : use.type;
  return { ...use, fullType };
}

/** `x.state.a.b` from `x.state`: the outermost static member and the keys after `state`. */
function staticChain(member: SgNode): { node: SgNode; path: string[] } {
  let node = member;
  const path: string[] = [];
  for (;;) {
    const parent = node.parent();
    if (parent?.is("member_expression") && parent.field("object")?.text() === node.text()) {
      const prop = parent.field("property");
      if (!prop || prop.is("private_property_identifier")) break;
      // A method call on the value (`state.list.filter(...)`) ends the path.
      const grand = parent.parent();
      if (grand?.is("call_expression") && grand.field("function")?.text() === parent.text()) break;
      path.push(prop.text());
      node = parent;
      continue;
    }
    if (parent?.is("subscript_expression") && parent.field("object")?.text() === node.text()) {
      const key = stringValue(parent.field("index"));
      if (!key) break;
      path.push(key.value);
      node = parent;
      continue;
    }
    break;
  }
  return { node, path };
}

/** Uses of an action's context: `context.commit(...)`, or `commit(...)` from `{ commit }`. */
function contextUses(handler: SgNode, module: Module, root: boolean, add: (use: StoreUse | null) => void): void {
  const param = paramsOf(handler)[0];
  if (!param) return;
  const body = handler.field("body");
  if (!body) return;
  const pattern = param.is("assignment_pattern") ? param.field("left")! : param;
  const boundTo = (id: SgNode) => {
    const decl = declarationOf(id);
    return decl?.kind === "param" && decl.fn.range().start.index === handler.range().start.index && decl.index === 0;
  };
  if (pattern.is("identifier")) {
    const name = pattern.text();
    for (const member of body.findAll({ rule: { kind: "member_expression" } })) {
      const object = unwrap(member.field("object"));
      const prop = member.field("property")?.text() ?? "";
      if (!object?.is("identifier") || object.text() !== name || !(CONTEXT_API as readonly string[]).includes(prop) || !boundTo(object)) continue;
      add(useOf(member, prop as StoreApi, "context", object, "script", module, root));
    }
    return;
  }
  if (!pattern.is("object_pattern")) return;
  for (const prop of named(pattern)) {
    let api: string | null = null;
    let local: string | null = null;
    if (prop.is("shorthand_property_identifier_pattern")) api = local = prop.text();
    else if (prop.is("pair_pattern")) {
      api = keyName(prop.field("key"));
      const value = prop.field("value");
      local = value?.is("identifier") ? value.text() : null;
    } else if (prop.is("object_assignment_pattern")) {
      api = local = prop.field("left")?.text() ?? null;
    }
    if (!api || !local || !(CONTEXT_API as readonly string[]).includes(api)) continue;
    for (const id of body.findAll({ rule: { kind: "identifier", regex: `^${local.replace(/\$/g, "\\$")}$` } })) {
      if (!boundTo(id)) continue;
      const parent = id.parent();
      if (api === "commit" || api === "dispatch") {
        if (!parent?.is("call_expression") || parent.field("function")?.text() !== id.text()) continue;
        add(typed({ ...emptyUse(parent, api, id, module), node: parent }, argsOf(parent), module, root));
      } else {
        if (api === "state" || api === "rootState") {
          const { node, path } = staticChainFromId(id);
          add({ ...emptyUse(node, api, id, module), path });
        } else {
          const p = id.parent();
          if (p?.is("member_expression") && p.field("object")?.text() === id.text()) {
            add(withType({ ...emptyUse(p, api as StoreApi, id, module), type: p.field("property")?.text() ?? null, typeNode: p.field("property") }, module, api === "rootGetters"));
          } else if (p?.is("subscript_expression") && p.field("object")?.text() === id.text()) {
            const found = stringValue(p.field("index"));
            add(withType({ ...emptyUse(p, api as StoreApi, id, module), type: found?.value ?? null, typeNode: p.field("index"), constant: found?.constant ?? null }, module, api === "rootGetters"));
          }
        }
      }
    }
  }
}

function staticChainFromId(id: SgNode): { node: SgNode; path: string[] } {
  const parent = id.parent();
  if (parent?.is("member_expression") && parent.field("object")?.text() === id.text()) {
    const first = parent.field("property")?.text();
    const rest = staticChain(parent);
    return { node: rest.node, path: first ? [first, ...rest.path] : rest.path };
  }
  return { node: id, path: [] };
}

function emptyUse(node: SgNode, api: StoreApi, receiverNode: SgNode, module: Module): StoreUse {
  return {
    node,
    api,
    receiver: "context",
    receiverNode,
    type: null,
    fullType: null,
    typeNode: null,
    types: [],
    constant: null,
    payloadNode: null,
    optionsNode: null,
    root: false,
    objectStyle: false,
    path: [],
    module: module.path,
    where: "script",
    file: fileOf(node),
    line: lineOf(node),
  };
}
