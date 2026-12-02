import { files } from "codemod/files";
import { parse, type SgNode } from "codemod/ast-grep";
import { fullPathOfId, isAncestorId, paramsOfId, routeIdOfFile, toOfId, type RouteKind } from "./paths.ts";
import type { Project } from "./project.ts";
import { innermostCallee, routerApiOf, stringNode } from "./bindings.ts";

/** A route the file-based router builds from a file under the routes directory. */
export interface FileRoute {
  /** The `createFileRoute(...)` (or root route) call in the file; null when the file has none yet. */
  node: SgNode | null;
  /** The string literal holding the id in that call. */
  idNode: SgNode | null;
  /** Relative to the target. */
  file: string;
  /** The `.lazy` file that splits this route, relative to the target. */
  lazyFile: string | null;
  /** `/posts/$postId`; `/posts/` for an index; `__root__` for the root. */
  id: string;
  /** The URL path it matches: `/posts/$postId`, `/posts/` for an index, `` for a pathless layout. */
  fullPath: string;
  /** What `<Link to>` takes for it. */
  to: string;
  parentId: string | null;
  kind: RouteKind;
  params: string[];
  /** The package directory it belongs to. */
  project: string;
}

const ROUTE_FILE = /\.(tsx|ts|jsx|js|vue)$/;
const DEFINERS = new Set(["createFileRoute", "createLazyFileRoute", "createRootRoute", "createRootRouteWithContext"]);

export function parseFile(path: string): SgNode {
  return parse({ text: files.read(path), path }).root();
}

/** The route-defining call in a route file: the outermost call of `createFileRoute('/x')({...})`. */
export function definitionCall(root: SgNode): { node: SgNode; idNode: SgNode | null } | null {
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    if (call.parent()?.kind() === "call_expression" && call.parent()?.field("function")?.equals(call)) continue;
    const { callee, inner } = innermostCallee(call);
    const api = routerApiOf(callee);
    if (!api || !DEFINERS.has(api)) continue;
    const idArg = inner.field("arguments")?.children().find((c) => c.isNamed());
    return { node: call, idNode: api.startsWith("createRoot") ? null : stringNode(idArg) };
  }
  return null;
}

/** Every file route of a project, parents filled in, sorted by id. Lazy files fold into the route they split. */
export function discoverRoutes(project: Project): FileRoute[] {
  const { config } = project;
  if (config.virtualRouteConfig) {
    throw new Error(`${project.configSource}: virtual file routes (virtualRouteConfig) aren't supported by tanstackRouter() yet`);
  }
  const naming = { indexToken: config.indexToken, routeToken: config.routeToken, ignorePrefix: config.routeFileIgnorePrefix };
  const base = config.routesDirectory;
  const byId = new Map<string, FileRoute>();
  const lazies: { id: string; file: string }[] = [];
  for (const path of files.list(`${base}/**/*`)) {
    if (!ROUTE_FILE.test(path)) continue;
    let relative = path.slice(base.length + 1);
    if (config.routeFilePrefix) {
      if (!relative.split("/").at(-1)!.startsWith(config.routeFilePrefix)) continue;
      relative = relative.split(config.routeFilePrefix).join("");
    }
    const found = routeIdOfFile(relative, naming);
    if (!found) continue;
    if (found.lazy) {
      lazies.push({ id: found.id, file: path });
      continue;
    }
    const def = path.endsWith(".vue") ? null : definitionCall(parseFile(path));
    byId.set(found.id, {
      node: def?.node ?? null,
      idNode: def?.idNode ?? null,
      file: path,
      lazyFile: null,
      id: found.id,
      fullPath: fullPathOfId(found.id),
      to: toOfId(found.id),
      parentId: null,
      kind: found.kind,
      params: paramsOfId(found.id),
      project: project.dir,
    });
  }
  for (const lazy of lazies) {
    const route = byId.get(lazy.id);
    if (route) route.lazyFile = lazy.file;
    else
      byId.set(lazy.id, {
        node: null, idNode: null, file: lazy.file, lazyFile: lazy.file, id: lazy.id,
        fullPath: fullPathOfId(lazy.id), to: toOfId(lazy.id), parentId: null, kind: "lazy",
        params: paramsOfId(lazy.id), project: project.dir,
      });
  }
  const order = (r: FileRoute) => (r.kind === "root" ? "" : r.id);
  const routes = [...byId.values()].sort((a, b) => (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0));
  for (const route of routes) {
    if (route.kind === "root") continue;
    let parent = byId.has("__root__") ? "__root__" : null;
    for (const other of routes) {
      if (other.kind === "root" || !isAncestorId(other.id, route.id)) continue;
      if (!parent || parent === "__root__" || other.id.length > parent.length) parent = other.id;
    }
    route.parentId = parent;
  }
  return routes;
}
