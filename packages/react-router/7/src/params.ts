// Where code reads a route's URL params: `params.id` in loaders, actions and
// route components, and `useParams()`.

import { type SgNode } from "codemod/ast-grep";
import { calleeApi, usesOf } from "./apis.ts";
import { firstParam, stringValue } from "./ast.ts";
import type { App, Route } from "./routes.ts";

export interface ParamUse {
  /**
   * The node naming the param: the property in `params.id`, the string in
   * `params["id"]`, or the key in `const { id } = params`.
   */
  node: SgNode;
  name: string;
  /** `member` (`params.id`), `subscript` (`params["id"]`), `shorthand` (`{ id }`), or `key` (`{ id: userId }`). */
  form: "member" | "subscript" | "shorthand" | "key";
  /** Where the params object came from. */
  via: "loader" | "action" | "clientLoader" | "clientAction" | "component" | "useParams";
  /** The route whose code reads it (the declaring route or a descendant). */
  routeId: string;
}

/**
 * The param reads in `route`'s own code (loader, action, client loader and
 * action, component, and `useParams()` in its module or component) and in
 * its descendants', which see the same params.
 */
export function paramUsesIn(app: App, route: Route): ParamUse[] {
  const out: ParamUse[] = [];
  for (const r of [route, ...descendants(app, route)]) out.push(...ownParamUses(r));
  return out;
}

export function descendants(app: App, route: Route): Route[] {
  const out: Route[] = [];
  const walk = (id: string) => {
    for (const child of app.routes.filter((r) => r.parentId === id)) {
      out.push(child);
      walk(child.id);
    }
  };
  walk(route.id);
  return out;
}

const seen = new Map<string, ParamUse[]>();

function ownParamUses(route: Route): ParamUse[] {
  const key = route.id;
  const cached = seen.get(key);
  if (cached) return cached;
  const out: ParamUse[] = [];
  const functions: [SgNode | null, ParamUse["via"]][] = [
    [route.loaderNode, "loader"],
    [route.actionNode, "action"],
    [route.clientLoaderNode, "clientLoader"],
    [route.clientActionNode, "clientAction"],
    [route.componentNode, "component"],
  ];
  for (const [fn, via] of functions) {
    if (!fn) continue;
    const binding = paramsBinding(fn);
    if (binding) out.push(...readsOf(binding.node, via, route.id, binding.args));
  }
  const scope = route.moduleNode ?? route.componentNode;
  if (scope) {
    for (const call of scope.findAll({ rule: { kind: "call_expression" } })) {
      if (calleeApi(call)?.name !== "useParams") continue;
      out.push(...readsOf(call, "useParams", route.id));
    }
  }
  seen.set(key, out);
  return out;
}

/**
 * The node standing for the params object in a loader, action or component:
 * `params` in `({ params })`, the pattern in `({ params: { id } })`, or
 * `args.params` member expressions for `(args)`.
 */
function paramsBinding(fn: SgNode): { node: SgNode; args: boolean } | null {
  const first = firstParam(fn);
  if (!first) return null;
  if (first.kind() === "object_pattern") {
    for (const entry of first.children()) {
      if (entry.kind() === "shorthand_property_identifier_pattern" && entry.text() === "params") return { node: entry, args: false };
      if (entry.kind() === "pair_pattern" && entry.field("key")?.text() === "params") return { node: entry.field("value")!, args: false };
      if (entry.kind() === "object_assignment_pattern" && entry.field("left")?.text() === "params") return { node: entry.field("left")!, args: false };
    }
    return null;
  }
  if (first.kind() === "identifier") return { node: first, args: true };
  return null;
}

/**
 * The param reads of a params object, given as the binding that holds it
 * (identifier or pattern) or the `useParams()` call. An identifier `args`
 * whose `.params` is read (`args.params.id`) counts as holding the object.
 */
function readsOf(holder: SgNode, via: ParamUse["via"], routeId: string, args = false): ParamUse[] {
  const out: ParamUse[] = [];
  const fromPattern = (pattern: SgNode) => {
    for (const entry of pattern.children()) {
      if (entry.kind() === "shorthand_property_identifier_pattern")
        out.push({ node: entry, name: entry.text(), form: "shorthand", via, routeId });
      else if (entry.kind() === "object_assignment_pattern") {
        const left = entry.field("left")!;
        out.push({ node: left, name: left.text(), form: "shorthand", via, routeId });
      } else if (entry.kind() === "pair_pattern") {
        const key = entry.field("key")!;
        out.push({ node: key, name: stringValue(key) ?? key.text(), form: "key", via, routeId });
      }
    }
  };
  const fromExpression = (expr: SgNode) => {
    const parent = expr.parent();
    if (!parent) return;
    if (parent.kind() === "member_expression" && parent.field("object")?.equals(expr)) {
      const prop = parent.field("property")!;
      out.push({ node: prop, name: prop.text(), form: "member", via, routeId });
    } else if (parent.kind() === "subscript_expression" && parent.field("object")?.equals(expr)) {
      const index = parent.field("index");
      const name = stringValue(index);
      if (index && name !== null) out.push({ node: index, name, form: "subscript", via, routeId });
    } else if (parent.kind() === "variable_declarator" && parent.field("value")?.equals(expr)) {
      const name = parent.field("name");
      if (name?.kind() === "object_pattern") fromPattern(name);
      else if (name?.kind() === "identifier") usesOf(name).forEach(fromExpression);
    } else if (parent.kind() === "non_null_expression" || parent.kind() === "as_expression" || parent.kind() === "parenthesized_expression") fromExpression(parent);
  };
  if (holder.kind() === "object_pattern") fromPattern(holder);
  else if (holder.kind() === "call_expression") fromExpression(holder);
  else if (holder.kind() === "identifier" || holder.kind() === "shorthand_property_identifier_pattern") {
    for (const use of usesOf(holder)) {
      // `args.params.id`: an `args` identifier holds the whole argument.
      const parent = use.parent();
      if (!args) fromExpression(use);
      else if (parent?.kind() === "member_expression" && parent.field("property")?.text() === "params") fromExpression(parent);
    }
  }
  return out;
}
