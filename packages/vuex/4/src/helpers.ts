// Component binding helpers: mapState, mapGetters, mapMutations, mapActions,
// with or without a namespace, and through createNamespacedHelpers().

import type { SgNode } from "codemod/ast-grep";

import { apiOf } from "./bindings.ts";
import { argsOf, declarationOf, programsOf, fileOf, isFunction, keyName, lineOf, named, paramsOf, propertyKey, propertiesOf, resolveValue, stringValue, unwrap } from "./syntax.ts";

export const MAP_HELPERS = ["mapState", "mapGetters", "mapMutations", "mapActions"] as const;
export type MapHelperName = (typeof MAP_HELPERS)[number];

export interface MapEntry {
  /** The array item or object property. */
  node: SgNode;
  /** The name it adds to the component (`errors` in `{ errors: ... }`, `isAdmin` in `["isAdmin"]`). */
  local: string | null;
  /** The state key, getter or type it maps, as written (constants followed); null for a function. */
  target: string | null;
  /** `target` with the helper's namespace. */
  fullTarget: string | null;
  targetNode: SgNode | null;
  /** The constant the target is written as, or null. */
  constant: string | null;
  /** A function value (`state => state.auth.errors`, `(commit, x) => commit("a", x)`), or null. */
  fnNode: SgNode | null;
  /** mapState's function form when it reads a path of its state argument: `["auth", "errors"]`. */
  statePath: string[] | null;
}

export interface MapHelper {
  /** The `mapState(...)` call. */
  node: SgNode;
  helper: MapHelperName;
  /** The namespace (`"account"`), from the first argument or createNamespacedHelpers(), or null. */
  namespace: string | null;
  namespaceNode: SgNode | null;
  /** The createNamespacedHelpers() call the helper came from, or null. */
  namespacedHelpersNode: SgNode | null;
  form: "array" | "object" | "other";
  /** The map argument as written. */
  mapNode: SgNode | null;
  entries: MapEntry[];
  /** The component option the result is spread into (`computed`, `methods`), or null. */
  section: string | null;
  /** Whether the call is spread (`...mapState(...)`). */
  spread: boolean;
  file: string;
  line: number;
}

export interface NamespacedHelpers {
  /** The `createNamespacedHelpers("ns")` call. */
  node: SgNode;
  namespace: string | null;
  namespaceNode: SgNode | null;
  /** Local names of the helpers taken from it: `{ mapState: "mapState", mapActions: "mapAccountActions" }`, or `{}` when kept as an object. */
  bindings: Partial<Record<MapHelperName, string>>;
  /** The variable holding the helpers object (`helpers` in `const helpers = createNamespacedHelpers(...)`), or null. */
  objectName: string | null;
  file: string;
  line: number;
}


/** Every createNamespacedHelpers() call under `node`. */
export function findNamespacedHelpers(node: SgNode): NamespacedHelpers[] {
  const out: NamespacedHelpers[] = [];
  for (const program of programsOf(node)) {
    for (const call of program.findAll({ rule: { kind: "call_expression" } })) {
      if (apiOf(call.field("function"))?.name !== "createNamespacedHelpers") continue;
      const nsNode = argsOf(call)[0] ?? null;
      const bindings: Partial<Record<MapHelperName, string>> = {};
      let objectName: string | null = null;
      const parent = call.parent();
      if (parent?.is("variable_declarator")) {
        const pattern = parent.field("name");
        if (pattern?.is("identifier")) objectName = pattern.text();
        for (const prop of named(pattern?.is("object_pattern") ? pattern : null)) {
          if (prop.is("shorthand_property_identifier_pattern") && isHelper(prop.text())) bindings[prop.text() as MapHelperName] = prop.text();
          if (prop.is("pair_pattern")) {
            const key = keyName(prop.field("key"));
            if (key && isHelper(key)) bindings[key] = prop.field("value")?.text() ?? key;
          }
        }
      }
      out.push({ node: call, namespace: stringValue(nsNode)?.value ?? null, namespaceNode: nsNode, bindings, objectName, file: fileOf(call), line: lineOf(call) });
    }
  }
  return out;
}

function isHelper(name: string): name is MapHelperName {
  return (MAP_HELPERS as readonly string[]).includes(name);
}

/** The helper a callee is (`mapState`, `Vuex.mapState`, or one from createNamespacedHelpers), with the namespaced helpers call. */
function helperOf(callee: SgNode | null): { helper: MapHelperName; from: SgNode | null } | null {
  const fn = unwrap(callee);
  if (!fn) return null;
  const api = apiOf(fn);
  if (api && isHelper(api.name)) return { helper: api.name, from: null };
  if (fn.is("identifier")) {
    const decl = declarationOf(fn);
    if (decl?.kind !== "variable" || !decl.pattern.is("object_pattern")) return null;
    const value = unwrap(decl.node.field("value"));
    if (!value?.is("call_expression") || apiOf(value.field("function"))?.name !== "createNamespacedHelpers") return null;
    for (const prop of named(decl.pattern)) {
      const local = prop.is("pair_pattern") ? prop.field("value")?.text() : prop.text();
      const key = prop.is("pair_pattern") ? keyName(prop.field("key")) : prop.text();
      if (local === fn.text() && key && isHelper(key)) return { helper: key, from: value };
    }
    return null;
  }
  if (fn.is("member_expression")) {
    const prop = fn.field("property")?.text() ?? "";
    if (!isHelper(prop)) return null;
    const object = resolveValue(fn.field("object"));
    if (object?.is("call_expression") && apiOf(object.field("function"))?.name === "createNamespacedHelpers") return { helper: prop, from: object };
  }
  return null;
}

/** Every mapState / mapGetters / mapMutations / mapActions call under `node`. */
export function findMapHelpers(node: SgNode): MapHelper[] {
  const out: MapHelper[] = [];
  for (const program of programsOf(node)) {
    for (const call of program.findAll({ rule: { kind: "call_expression" } })) {
      const found = helperOf(call.field("function"));
      if (!found) continue;
      const args = argsOf(call);
      let namespaceNode: SgNode | null = null;
      let mapNode: SgNode | null = args[0] ?? null;
      if (found.from) namespaceNode = argsOf(found.from)[0] ?? null;
      if (args.length > 1) {
        namespaceNode = args[0];
        mapNode = args[1];
      }
      const ns = namespaceNode ? stringValue(namespaceNode)?.value ?? null : null;
      const map = resolveValue(mapNode) ?? unwrap(mapNode);
      const form: MapHelper["form"] = map?.is("array") ? "array" : map?.is("object") ? "object" : "other";
      const prefix = ns === null ? "" : ns.endsWith("/") ? ns : `${ns}/`;
      const entries = form === "array" ? named(map).map((item) => arrayEntry(item, prefix)) : form === "object" ? propertiesOf(map!).map((p) => objectEntry(p, found.helper, prefix)) : [];
      const parent = call.parent();
      const spread = !!parent?.is("spread_element");
      const section = spread ? sectionOf(parent!) : null;
      out.push({ node: call, helper: found.helper, namespace: ns, namespaceNode, namespacedHelpersNode: found.from, form, mapNode, entries, section, spread, file: fileOf(call), line: lineOf(call) });
    }
  }
  return out;
}

function sectionOf(spread: SgNode): string | null {
  const object = spread.parent();
  const pair = object?.parent();
  return pair?.is("pair") ? keyName(pair.field("key")) : null;
}

function arrayEntry(item: SgNode, prefix: string): MapEntry {
  const found = stringValue(item);
  const target = found?.value ?? null;
  return { node: item, local: target, target, fullTarget: target === null ? null : prefix + target, targetNode: item, constant: found?.constant ?? null, fnNode: null, statePath: null };
}

function objectEntry(prop: SgNode, helper: MapHelperName, prefix: string): MapEntry {
  const key = propertyKey(prop);
  const local = key?.is("computed_property_name") ? stringValue(named(key)[0])?.value ?? null : keyName(key);
  const value = prop.is("pair") ? prop.field("value") : prop.is("method_definition") ? prop : null;
  const fn = value && (prop.is("method_definition") || isFunction(unwrap(value))) ? (prop.is("method_definition") ? prop : unwrap(value)) : null;
  if (fn) {
    return { node: prop, local, target: null, fullTarget: null, targetNode: null, constant: null, fnNode: fn, statePath: helper === "mapState" ? statePathOf(fn) : null };
  }
  const found = stringValue(value);
  const target = found?.value ?? null;
  return { node: prop, local, target, fullTarget: target === null ? null : prefix + target, targetNode: value, constant: found?.constant ?? null, fnNode: null, statePath: null };
}

/** `["auth", "errors"]` for `(state) => state.auth.errors`. */
function statePathOf(fn: SgNode): string[] | null {
  const param = paramsOf(fn)[0];
  if (!param?.is("identifier")) return null;
  let body = unwrap(fn.field("body"));
  if (body?.is("statement_block")) {
    const statements = named(body);
    if (statements.length !== 1 || !statements[0].is("return_statement")) return null;
    body = unwrap(named(statements[0])[0]);
  }
  const path: string[] = [];
  let current = body;
  while (current?.is("member_expression")) {
    path.unshift(current.field("property")!.text());
    current = unwrap(current.field("object"));
  }
  return current?.is("identifier") && current.text() === param.text() ? path : null;
}
