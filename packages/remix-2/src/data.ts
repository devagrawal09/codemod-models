// Where route data in a component comes from: the loader or action behind
// `useLoaderData()`, `useActionData()` and `useRouteLoaderData(id)`.

import { type SgNode } from "codemod/ast-grep";
import { calleeApi } from "./apis.ts";
import { stringValue, unwrap } from "./ast.ts";
import { routeOfIn, type App, type Route } from "./routes.ts";

export interface DataSource {
  /** The hook call. */
  node: SgNode;
  kind: "loader" | "action";
  routeId: string;
  /** The loader or action function (the client one when only it exists); null when the route has none. */
  functionNode: SgNode | null;
}

export function dataSourceIn(app: App, node: SgNode): DataSource | null {
  const target = unwrap(node);
  if (target?.kind() !== "call_expression") return null;
  const api = calleeApi(target)?.name;
  if (api === "useLoaderData" || api === "useActionData") {
    const route = routeOfIn(app, target);
    return route ? source(target, api === "useLoaderData" ? "loader" : "action", route) : null;
  }
  if (api === "useRouteLoaderData") {
    const id = stringValue(target.field("arguments")?.children().find((c) => c.isNamed()) ?? null);
    const route = id === null ? null : app.routes.find((r) => r.id === id);
    return route ? source(target, "loader", route) : null;
  }
  return null;
}

function source(node: SgNode, kind: DataSource["kind"], route: Route): DataSource {
  const functionNode = kind === "loader" ? route.loaderNode ?? route.clientLoaderNode : route.actionNode ?? route.clientActionNode;
  return { node, kind, routeId: route.id, functionNode };
}
