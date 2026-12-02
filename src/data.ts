// Where route data in a component comes from: the loader or action behind
// `useLoaderData()`, `useActionData()`, `useRouteLoaderData(id)` and the
// `loaderData`/`actionData` props of framework-mode route components.

import { type SgNode } from "codemod/ast-grep";
import { calleeApi } from "./apis.ts";
import { firstParam, stringValue, unwrap } from "./ast.ts";
import { routeOfIn, type App } from "./routes.ts";

export interface DataSource {
  /** The hook call, or the `loaderData`/`actionData` prop's binding. */
  node: SgNode;
  kind: "loader" | "action";
  routeId: string;
  /** The loader or action function (the client one when only it exists); null when the route has none. */
  functionNode: SgNode | null;
}

const PROPS: Record<string, DataSource["kind"]> = { loaderData: "loader", actionData: "action" };

export function dataSourceIn(app: App, node: SgNode): DataSource | null {
  const target = unwrap(node);
  if (!target) return null;
  if (target.kind() === "call_expression") {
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
  // A `loaderData` prop of a route component: `export default function Page({ loaderData })`.
  const name = target.kind() === "shorthand_property_identifier_pattern" ? target.text() : target.parent()?.kind() === "pair_pattern" ? target.parent()!.field("key")?.text() : null;
  const kind = name ? PROPS[name] : undefined;
  if (!kind) return null;
  const route = routeOfIn(app, target);
  if (!route?.componentNode) return null;
  const props = firstParam(route.componentNode);
  if (!props || !(props.range().start.index <= target.range().start.index && target.range().end.index <= props.range().end.index)) return null;
  return source(target, kind, route);
}

function source(node: SgNode, kind: DataSource["kind"], route: App["routes"][number]): DataSource {
  const functionNode = kind === "loader" ? route.loaderNode ?? route.clientLoaderNode : route.actionNode ?? route.clientActionNode;
  return { node, kind, routeId: route.id, functionNode };
}
