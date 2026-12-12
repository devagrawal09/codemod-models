// The component a <Route component={X}> renders, and whether it reads the
// route props (match, location, history) v5 passes it.

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { apiOf } from "./apis.ts";
import { firstParam, unwrap } from "./ast.ts";
import type { Route } from "./routes.ts";

/** What `component={X}` names. */
export interface RouteComponent {
  /** The `component` prop's expression. */
  node: SgNode;
  /** `X`, or `Pages.X` for a member expression. */
  name: string;
  /** Where it comes from: declared in this file, imported, or something the model can't follow (a React Router export, an expression). */
  source: "local" | "import" | "unknown";
  /** The function or class declaring it, for a local one. */
  declarationNode: SgNode | null;
  /** A function, an arrow, or a class. */
  shape: "function" | "class" | null;
  /** How many parameters a function component declares (props is the first); null for a class or unknown. */
  paramCount: number | null;
  /** Reads `arguments`. */
  usesArguments: boolean;
  /** Takes props in a way that could reach `match`, `location` or `history`: a first parameter, `arguments`, or a class's `this.props`. Null when the model can't see the declaration. */
  takesRouteProps: boolean | null;
}

/** The component behind a route's `component` prop, or null when it has none. */
export function routeComponentOf(route: Route): RouteComponent | null {
  const node = unwrap(route.componentNode);
  if (!node) return null;
  const name = node.text();
  const base: RouteComponent = { node, name, source: "unknown", declarationNode: null, shape: null, paramCount: null, usesArguments: false, takesRouteProps: null };
  if (node.kind() !== "identifier") return base;
  if (apiOf(node)) return base;
  const def = symbols("tsx").definition.get(node)?.[0]?.node ?? null;
  if (!def) return base;
  if (def.kind() === "import_specifier" || def.ancestors().some((a) => a.kind() === "import_statement")) return { ...base, source: "import" };
  const holder = def.kind() === "identifier" ? def.parent() : def;
  let decl: SgNode | null = holder;
  if (decl?.kind() === "variable_declarator") decl = unwrap(decl.field("value"));
  if (!decl) return base;
  const kind = String(decl.kind());
  if (kind === "class_declaration" || kind === "class") {
    return { ...base, source: "local", declarationNode: decl, shape: "class", takesRouteProps: decl.text().includes("this.props") || decl.text().includes("props") };
  }
  if (!/^(function_declaration|function_expression|arrow_function|function)$/.test(kind)) return { ...base, source: "local", declarationNode: decl };
  const params = decl.field("parameter") ? 1 : (decl.field("parameters")?.children().filter((c) => c.isNamed() && c.kind() !== "comment").length ?? 0);
  const usesArguments = decl.findAll({ rule: { kind: "identifier", regex: "^arguments$" } }).length > 0;
  return {
    ...base,
    source: "local",
    declarationNode: decl,
    shape: "function",
    paramCount: params,
    usesArguments,
    takesRouteProps: params > 0 || usesArguments ? true : false,
  };
}

/** The props pattern of a function component: its first parameter, or null. */
export function propsParamOf(component: RouteComponent): SgNode | null {
  return component.declarationNode && component.shape === "function" ? firstParam(component.declarationNode) : null;
}
