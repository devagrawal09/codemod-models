// Stores, their options and their modules: `new Vuex.Store({...})`,
// `Vue.use(Vuex)`, getters/mutations/actions (computed keys from constants
// too), modules across files, and the store tree of the whole project.

import type { SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";

import { apiOf } from "./bindings.ts";
import {
  argsOf,
  fileOf,
  isFunction,
  keyName,
  keyOf,
  lineOf,
  named,
  propertiesOf,
  propertyKey,
  programsOf,
  propertyValue,
  resolveValue,
  rootsOfFile,
  sameNodeIn,
  stringValue,
  unwrap,
} from "./syntax.ts";

export interface Store {
  /** `new Vuex.Store({...})`. */
  node: SgNode;
  /** `Vuex.Store`, `Store`, or the alias it is imported as. */
  calleeNode: SgNode;
  /** The options argument as written (an object, or a reference to one), or null. */
  optionsNode: SgNode | null;
  /** `<RootState>` in `new Vuex.Store<RootState>(...)`, or null. */
  typeArgumentsNode: SgNode | null;
  /** The variable the store is assigned to, `default` when it is the default export, or null. */
  name: string | null;
  file: string;
  line: number;
}

export interface Install {
  /** `Vue.use(Vuex)`. */
  node: SgNode;
  /** What `.use` is called on (`Vue`). */
  receiverNode: SgNode;
  /** The Vuex binding passed (`Vuex`). */
  pluginNode: SgNode;
  /** The expression statement when the call is one by itself, else null. */
  statementNode: SgNode | null;
  file: string;
  line: number;
}

export type HandlerKind = "getter" | "mutation" | "action";

export interface Handler {
  /** The property: a pair, a method, or a shorthand property. */
  node: SgNode;
  kind: HandlerKind;
  /** The type (or getter name) it registers, resolved through constants; null when it can't be read. */
  name: string | null;
  nameNode: SgNode | null;
  /** How the key is written: `login`, `"login"`, or `[LOGIN]`. */
  keyKind: "identifier" | "string" | "computed";
  /** The constant a computed key names (`LOGIN`, `types.LOGIN`), or null. */
  constant: string | null;
  /** The function that handles it, or null when it can't be followed. */
  handlerNode: SgNode | null;
  /** An action registered on the root (`{ root: true, handler }` in a namespaced module). */
  root: boolean;
  file: string;
  line: number;
}

export interface ModuleRef {
  /** The module's key in `modules`. */
  name: string;
  keyNode: SgNode;
  /** The value as written (`home`, `{...}`). */
  valueNode: SgNode;
  /** The module's options object, followed through imports, or null. */
  node: SgNode | null;
  file: string;
  line: number;
}

export interface StoreOptions {
  /** The options object (followed through identifiers and imports). */
  node: SgNode;
  file: string;
  line: number;
  /** `state`'s value, or null. */
  stateNode: SgNode | null;
  /** `object`, `function` (a factory, as reusable modules need), or `other`. */
  stateKind: "object" | "function" | "other" | null;
  getters: Handler[];
  mutations: Handler[];
  actions: Handler[];
  modules: ModuleRef[];
  /** `namespaced: true`. */
  namespaced: boolean;
  /** The functions or calls in `plugins: [...]`. */
  pluginNodes: SgNode[];
  strictNode: SgNode | null;
  devtoolsNode: SgNode | null;
}

export interface Module {
  /** The module's options object. */
  node: SgNode;
  /** Keys from the root: `["account", "profile"]`; `[]` for the store's own options. */
  path: string[];
  /** The prefix its types get: `account/` when `account` is namespaced, `""` when none is. */
  namespace: string;
  namespaced: boolean;
  /** Where it is registered: `modules`, or a `registerModule()` call. */
  registeredBy: "store" | "modules" | "registerModule";
  /** The `modules` key or `registerModule()` call, or null for the store's options. */
  keyNode: SgNode | null;
  file: string;
  line: number;
}

const STORE_KEYS = ["state", "getters", "mutations", "actions", "modules", "namespaced", "plugins", "strict", "devtools"];

// ---------------------------------------------------------------- stores

/** Every `new Vuex.Store(...)` under `node`. */
export function findStores(node: SgNode): Store[] {
  const out: Store[] = [];
  for (const expr of programsOf(node).flatMap((p) => p.findAll({ rule: { kind: "new_expression" } }))) {
    if (apiOf(expr.field("constructor"))?.name !== "Store") continue;
    out.push({
      node: expr,
      calleeNode: expr.field("constructor")!,
      optionsNode: argsOf(expr)[0] ?? null,
      typeArgumentsNode: expr.field("type_arguments") ?? named(expr).find((c) => c.is("type_arguments")) ?? null,
      name: assignedName(expr),
      file: fileOf(expr),
      line: lineOf(expr),
    });
  }
  return out;
}

function assignedName(expr: SgNode): string | null {
  let current = expr;
  let parent = current.parent();
  while (parent && (parent.is("parenthesized_expression") || parent.is("as_expression") || parent.is("satisfies_expression"))) {
    current = parent;
    parent = current.parent();
  }
  if (parent?.is("variable_declarator")) return parent.field("name")?.text() ?? null;
  if (parent?.is("export_statement")) return "default";
  if (parent?.is("assignment_expression")) return parent.field("left")?.text() ?? null;
  return null;
}

/** Whether `node` is (or refers to) a `new Vuex.Store(...)`. */
export function isStore(node: SgNode | null | undefined): boolean {
  return !!storeOf(node);
}

/** The `new Vuex.Store(...)` an expression is or refers to (an import of a store module too), or null. */
export function storeOf(node: SgNode | null | undefined): SgNode | null {
  const target = resolveValue(node);
  if (target?.is("new_expression") && apiOf(target.field("constructor"))?.name === "Store") return target;
  return null;
}

/** Every `Vue.use(Vuex)` under `node`: a `.use()` call given Vuex itself. */
export function findInstalls(node: SgNode): Install[] {
  const out: Install[] = [];
  for (const call of programsOf(node).flatMap((p) => p.findAll({ rule: { kind: "call_expression" } }))) {
    const fn = unwrap(call.field("function"));
    if (!fn?.is("member_expression") || fn.field("property")?.text() !== "use") continue;
    const plugin = argsOf(call)[0];
    if (apiOf(plugin)?.name !== "Vuex") continue;
    const parent = call.parent();
    out.push({
      node: call,
      receiverNode: fn.field("object")!,
      pluginNode: plugin,
      statementNode: parent?.is("expression_statement") ? parent : null,
      file: fileOf(call),
      line: lineOf(call),
    });
  }
  return out;
}

// ---------------------------------------------------------------- options

/** The options object a store or module node holds: from `new Vuex.Store(x)`, `x`, or a reference to `x`. */
function optionsObject(node: SgNode | null | undefined): SgNode | null {
  let n = unwrap(node);
  if (n?.is("new_expression")) n = argsOf(n)[0] ?? null;
  const target = resolveValue(n);
  if (target?.is("object")) return target;
  // `() => ({...})` is not a module; a call that returns one can't be followed.
  return null;
}

/** A store's or module's options, each part followed through constants and imports; null when the object can't be found. */
export function storeOptionsOf(node: SgNode | null | undefined): StoreOptions | null {
  const object = optionsObject(node);
  if (!object) return null;
  const stateNode = propertyValue(object, "state");
  const state = stateNode?.is("method_definition") ? stateNode : resolveValue(stateNode) ?? stateNode;
  const namespaced = unwrap(propertyValue(object, "namespaced"));
  const plugins = resolveValue(propertyValue(object, "plugins"));
  return {
    node: object,
    file: fileOf(object),
    line: lineOf(object),
    stateNode,
    stateKind: !state ? null : state.is("object") ? "object" : isFunction(state) ? "function" : "other",
    getters: handlers(propertyValue(object, "getters"), "getter"),
    mutations: handlers(propertyValue(object, "mutations"), "mutation"),
    actions: handlers(propertyValue(object, "actions"), "action"),
    modules: moduleRefs(propertyValue(object, "modules")),
    namespaced: !!namespaced && namespaced.is("true"),
    pluginNodes: plugins?.is("array") ? named(plugins) : [],
    strictNode: propertyValue(object, "strict"),
    devtoolsNode: propertyValue(object, "devtools"),
  };
}

function handlers(value: SgNode | null, kind: HandlerKind): Handler[] {
  const object = value?.is("shorthand_property_identifier") ? resolveValue(value) : resolveValue(value);
  if (!object?.is("object")) return [];
  const out: Handler[] = [];
  for (const prop of propertiesOf(object)) {
    const key = propertyKey(prop);
    if (!key) continue;
    let name: string | null;
    let constant: string | null = null;
    let keyKind: Handler["keyKind"];
    if (key.is("computed_property_name")) {
      keyKind = "computed";
      const inner = named(key)[0];
      const found = stringValue(inner);
      name = found?.value ?? null;
      constant = inner?.text() ?? null;
    } else {
      keyKind = key.is("string") ? "string" : "identifier";
      name = keyName(key);
    }
    let handler: SgNode | null = null;
    let root = false;
    if (prop.is("method_definition")) handler = prop;
    else {
      const raw = prop.is("pair") ? prop.field("value") : prop;
      const resolved = resolveValue(raw);
      if (resolved && isFunction(resolved)) handler = resolved;
      else if (resolved?.is("object") && kind === "action") {
        root = unwrap(propertyValue(resolved, "root"))?.is("true") ?? false;
        const h = propertyValue(resolved, "handler");
        handler = h?.is("method_definition") ? h : resolveValue(h);
        if (handler && !isFunction(handler)) handler = null;
      }
    }
    out.push({ node: prop, kind, name, nameNode: key, keyKind, constant, handlerNode: handler, root, file: fileOf(prop), line: lineOf(prop) });
  }
  return out;
}

function moduleRefs(value: SgNode | null): ModuleRef[] {
  const object = resolveValue(value);
  if (!object?.is("object")) return [];
  const out: ModuleRef[] = [];
  for (const prop of propertiesOf(object)) {
    const key = propertyKey(prop);
    if (!key || prop.is("method_definition")) continue;
    const name = key.is("computed_property_name") ? stringValue(named(key)[0])?.value ?? null : keyName(key);
    if (name === null) continue;
    const valueNode = prop.is("pair") ? prop.field("value")! : prop;
    out.push({ name, keyNode: key, valueNode, node: optionsObject(valueNode), file: fileOf(prop), line: lineOf(prop) });
  }
  return out;
}

// ---------------------------------------------------------------- modules

/** The store's own options and every module under it, with their paths and namespaces (modules in other files too). */
export function findModules(node: SgNode): Module[] {
  const out: Module[] = [];
  for (const store of findStores(node)) {
    const options = storeOptionsOf(store.node);
    if (options) walkModules(options, [], "", "store", null, out, new Set());
  }
  return out;
}

function walkModules(
  options: StoreOptions,
  path: string[],
  parentNamespace: string,
  registeredBy: Module["registeredBy"],
  keyNode: SgNode | null,
  out: Module[],
  seen: Set<string>,
): void {
  const k = `${keyOf(options.node)}|${path.join("/")}`;
  if (seen.has(k)) return;
  seen.add(k);
  const namespace = options.namespaced && path.length ? `${parentNamespace}${path[path.length - 1]}/` : parentNamespace;
  out.push({ node: options.node, path, namespace, namespaced: options.namespaced, registeredBy, keyNode, file: options.file, line: options.line });
  for (const ref of options.modules) {
    const child = ref.node ? storeOptionsOf(ref.node) : null;
    if (child) walkModules(child, [...path, ref.name], namespace, "modules", ref.keyNode, out, seen);
  }
}

/** Walks a module registered with `registerModule(path, module)`, under its parent from `known` (by path). */
export function walkRegisteredModule(moduleNode: SgNode, path: string[], call: SgNode, known: Module[], out: Module[]): void {
  const options = storeOptionsOf(moduleNode);
  if (!options) return;
  const parentPath = path.slice(0, -1).join("/");
  const parent = known.find((m) => m.path.join("/") === parentPath);
  walkModules(options, path, parent?.namespace ?? "", "registerModule", call, out, new Set());
}

// ---------------------------------------------------------------- the project's store tree

const SOURCE = /\.(m?[jt]sx?|vue)$/;
const SKIP_DIRS = /(^|\/)(node_modules|dist|build|\.git|coverage|\.nuxt|\.output)\//;

let treeCache: { key: string; modules: Module[] } | null = null;

/**
 * Every store module in the project: each store's options and modules
 * (`modules`, across files), and modules added with `registerModule()`.
 * Read from every source file that imports Vuex or calls `registerModule`.
 */
export function storeTree(): Module[] {
  const paths = files.list("**/*").filter((p) => SOURCE.test(p) && !SKIP_DIRS.test(p));
  const relevant: { path: string; text: string }[] = [];
  for (const path of paths) {
    const text = files.read(path);
    if (/["']vuex["'/]/.test(text) || text.includes("registerModule")) relevant.push({ path, text });
  }
  const key = relevant.map((r) => `${r.path}\0${r.text}`).join("\0\0");
  if (treeCache?.key === key) return treeCache.modules;
  const modules: Module[] = [];
  const seen = new Set<string>();
  for (const { path } of relevant) {
    for (const program of rootsOfFile(path)) {
      for (const store of findStores(program)) {
        const options = storeOptionsOf(store.node);
        if (options) walkModules(options, [], "", "store", null, modules, seen);
      }
    }
  }
  for (const { path } of relevant) {
    for (const program of rootsOfFile(path)) {
      for (const call of program.findAll({ rule: { kind: "call_expression" } })) {
        const fn = unwrap(call.field("function"));
        if (!fn?.is("member_expression") || fn.field("property")?.text() !== "registerModule") continue;
        if (!isStoreReceiver(fn.field("object"))) continue;
        const [pathArg, moduleArg] = argsOf(call);
        const modulePath = modulePathOf(pathArg);
        if (modulePath && moduleArg) walkRegisteredModule(moduleArg, modulePath, call, modules, modules);
      }
    }
  }
  treeCache = { key, modules };
  return modules;
}

/** `"a"` or `["a", "b"]` (constants followed) as a module path, or null. */
export function modulePathOf(node: SgNode | null | undefined): string[] | null {
  const n = resolveValue(node) ?? unwrap(node);
  if (!n) return null;
  if (n.is("array")) {
    const parts = named(n).map((p) => stringValue(p)?.value ?? null);
    return parts.every((p) => p !== null) ? (parts as string[]) : null;
  }
  const one = stringValue(node);
  return one ? [one.value] : null;
}

/** `this.$store`, `x.$store`, `$store`, or a reference to a `new Vuex.Store(...)`. */
export function isStoreReceiver(node: SgNode | null | undefined): boolean {
  const n = unwrap(node);
  if (!n) return false;
  if (n.is("member_expression") && n.field("property")?.text() === "$store") return true;
  if (n.is("identifier") && n.text() === "$store") return true;
  return isStore(n);
}

/** The module whose options object `node` is (or is inside), from the project's store tree, or null. */
export function moduleOf(node: SgNode): Module | null {
  const file = fileOf(node);
  const range = node.range();
  let best: Module | null = null;
  for (const module of storeTree()) {
    if (module.file !== file) continue;
    const r = module.node.range();
    if (r.start.index <= range.start.index && range.end.index <= r.end.index) {
      if (!best || r.end.index - r.start.index < best.node.range().end.index - best.node.range().start.index) best = module;
    }
  }
  return best;
}

/** The modules of the project's store tree whose options are in `root`'s file, with their nodes in `root`. */
export function modulesIn(root: SgNode): Module[] {
  const file = fileOf(root);
  const out: Module[] = [];
  const programs = programsOf(root);
  for (const module of storeTree()) {
    if (module.file !== file) continue;
    for (const program of programs) {
      const own = sameNodeIn(program, module.node);
      if (own) out.push({ ...module, node: own });
    }
  }
  return out;
}

export { STORE_KEYS };
