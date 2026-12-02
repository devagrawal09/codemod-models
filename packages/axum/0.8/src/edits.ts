// Edits. Each returns changes for `commitChanges()` and commits nothing; each
// throws, naming the file and line, when it can't make the change exactly.
import type { Edit, SgNode } from "codemod/ast-grep";
import { ensureImport, remove } from "codemod/ast-edit";
import { HTTP_METHODS } from "./api.ts";
import { formatPath, parsePath, type PathPart } from "./paths.ts";
import type { Nest, Route, Router } from "./routes.ts";
import { callOn, indentOf, methodCall, where } from "./syntax.ts";

export type Change = Edit;

/** A Rust string literal holding `text`, raw when `like` is raw. */
export function rustString(text: string, like?: SgNode | null): string {
  if (like?.is("raw_string_literal")) {
    let hashes = /^r(#*)"/.exec(like.text())![1];
    while (text.includes(`"${hashes}`)) hashes += "#";
    return `r${hashes}"${text}"${hashes}`;
  }
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
}

/**
 * Give a route or nest a new path. Changes the string literal holding it,
 * the `const` it names included. Throws when the path is built at run time.
 */
export function setPath(record: Route | Nest, path: string | ((parts: PathPart[]) => PathPart[])): Change[] {
  const literal = record.pathLiteralNode;
  if (!literal || record.path === null) throw new Error(`${where(record.pathNode)}: this path is built at run time; change it by hand`);
  const next = typeof path === "string" ? path : formatPath(path(parsePath(record.path)));
  if (next === record.path) return [];
  return [literal.replace(rustString(next, literal))];
}

/** Remove a `.route()` call from its chain. */
export function removeRoute(route: Route): Change[] {
  const receiver = methodCall(route.node)?.receiver;
  if (!receiver) throw new Error(`${where(route.node)}: can't find what this route is chained on`);
  const statement = route.node.parent();
  if (statement?.is("expression_statement") && !receiver.is("call_expression")) return [remove(statement)];
  return [route.node.replace(receiver.text())];
}

/** The last router call written in `router`'s first chain: where a new call goes. */
function chainEnd(router: Router): SgNode {
  let top = router.node;
  for (let next = callOn(top); next; next = callOn(top)) {
    if (!["route", "route_service", "nest", "nest_service", "merge", "fallback", "fallback_service"].includes(next.name)) break;
    top = next.call;
  }
  return top;
}

function appendCall(router: Router, callText: string): Change {
  const end = chainEnd(router);
  const args = end.is("call_expression") ? end.field("arguments") : null;
  if (!args || end.range().start.index === router.node.range().start.index && router.kind !== "new") {
    throw new Error(`${where(router.node)}: this router has no chain to add a call to`);
  }
  const indent = `${indentOf(end)}    `;
  return args.replace(`${args.text()}\n${indent}${callText}`);
}

/**
 * Add `.route(path, method(handler))` after the router's last route, nest
 * or merge, importing the method function. `handler` is Rust code.
 */
export function addRoute(router: Router, route: { path: string; method: string; handler: string }): Change[] {
  const method = route.method.toLowerCase();
  if (!HTTP_METHODS.includes(method)) throw new Error(`addRoute(): unknown method \`${route.method}\``);
  const { name, edit } = ensureImport(router.node, { from: "axum::routing", name: method });
  return [...(edit ? [edit] : []), appendCall(router, `.route(${rustString(route.path)}, ${name}(${route.handler}))`)];
}

/** Add `.layer(layer)` at the end of the router's chain of routes. `layer` is Rust code. */
export function addLayer(router: Router, layer: string): Change[] {
  return [appendCall(router, `.layer(${layer})`)];
}

