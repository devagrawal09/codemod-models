import type { SgNode } from "codemod/ast-grep";
import {
  apiOf,
  args,
  attributesOf,
  attributeValue,
  declaratorOf,
  findApiCalls,
  type ApiRef,
  unquote,
  usesOf,
} from "./bindings.ts";

// ---- Object literals ------------------------------------------------------------------

/** An object literal's properties by key: the value node (the key itself for `{ routes }`). */
export function propsOf(object: SgNode): Map<string, SgNode> {
  const out = new Map<string, SgNode>();
  for (const child of object.children()) {
    if (child.is("pair")) {
      const key = child.field("key");
      const value = child.field("value");
      if (key && value) out.set(unquote(key.text()), value);
    } else if (child.is("shorthand_property_identifier")) {
      out.set(child.text(), child);
    } else if (child.is("method_definition")) {
      const key = child.field("name");
      if (key) out.set(unquote(key.text()), child);
    }
  }
  return out;
}

function elementsOf(array: SgNode): SgNode[] {
  return array.children().filter((n) => n.isNamed() && !n.is("comment"));
}

/** The expression `node` stands for: itself, or the initializer of the `const` it names (any workspace file). */
function resolveValue(node: SgNode): SgNode {
  if (!node.is("identifier") && !node.is("shorthand_property_identifier")) return node;
  return declaratorOf(node)?.field("value") ?? node;
}

// ---- Routers --------------------------------------------------------------------------

/** A router: a `createRouter({ ... })` call. */
export interface Router {
  node: SgNode;
  api: "createRouter";
  /** The config object's properties by key. */
  options: Map<string, SgNode>;
  /** The config object. */
  configNode: SgNode | null;
  /** The `routes` array (resolved through a `const`). */
  routesNode: SgNode | null;
}

export function findRouters(node: SgNode): Router[] {
  return findApiCalls(node, ["createRouter"]).map(({ node: call }) => {
    const config = args(call)[0] ?? null;
    const options = config?.is("object") ? propsOf(config) : new Map<string, SgNode>();
    const routes = options.get("routes");
    return { node: call, api: "createRouter", options, configNode: config, routesNode: routes ? resolveValue(routes) : null };
  });
}

// ---- Routes ---------------------------------------------------------------------------

/** A route definition: a config object. */
export interface Route {
  node: SgNode;
  /** The `path` value: a string, an array of strings, or any expression. */
  pathNode: SgNode | null;
  /** The literal paths, or null when `path` isn't string literals. `[]` for a pathless layout. */
  paths: string[] | null;
  componentNode: SgNode | null;
  preloadNode: SgNode | null;
  matchFiltersNode: SgNode | null;
  infoNode: SgNode | null;
  /** The nested routes' nodes. */
  childNodes: SgNode[];
  /** The enclosing route's node, or null at the top. */
  parentNode: SgNode | null;
}

function literalPaths(value: SgNode | null): string[] | null {
  if (!value) return [];
  if (value.is("string")) return [unquote(value.text())];
  if (value.is("array")) {
    const items = elementsOf(value);
    return items.every((i) => i.is("string")) ? items.map((i) => unquote(i.text())) : null;
  }
  return null;
}

function routeFromObject(object: SgNode, parentNode: SgNode | null): Route {
  const props = propsOf(object);
  const children = props.get("children");
  const childValue = children ? resolveValue(children) : null;
  const childNodes = !childValue ? [] : childValue.is("array") ? elementsOf(childValue) : childValue.is("object") ? [childValue] : [];
  return {
    node: object,
    pathNode: props.get("path") ?? null,
    paths: literalPaths(props.get("path") ?? null),
    componentNode: props.get("component") ?? null,
    preloadNode: props.get("preload") ?? null,
    matchFiltersNode: props.get("matchFilters") ?? null,
    infoNode: props.get("info") ?? null,
    childNodes: childNodes.filter((n) => n.is("object") || isDefineRoute(n)),
    parentNode,
  };
}

function isDefineRoute(node: SgNode): boolean {
  return node.is("call_expression") && apiOf(node.field("function"))?.name === "defineRoute";
}

/** The object a route entry stands for: itself, or `defineRoute`'s argument. */
function routeObject(entry: SgNode): SgNode | null {
  const value = resolveValue(entry);
  if (value.is("object")) return value;
  if (isDefineRoute(value)) {
    const arg = args(value)[0];
    return arg?.is("object") ? arg : null;
  }
  return null;
}

/** Route arrays in `node`'s subtree: router `routes`, `defineRoutes([...])`, and arrays passed as either or as `children`. */
function routeArrays(node: SgNode): SgNode[] {
  const arrays: SgNode[] = [];
  for (const router of findRouters(node)) if (router.routesNode) arrays.push(router.routesNode);
  for (const { node: call } of findApiCalls(node, ["defineRoutes"])) {
    const arg = args(call)[0];
    if (arg) arrays.push(resolveValue(arg));
  }
  // `const routes = [...]` used as a router's routes or a route's children, possibly in another file.
  for (const declarator of node.findAll({ rule: { kind: "variable_declarator", has: { field: "value", kind: "array" } } })) {
    const name = declarator.field("name");
    if (!name?.is("identifier")) continue;
    if (usesOf(name).some(isRoutesPosition)) arrays.push(declarator.field("value")!);
  }
  return [...new Map(arrays.filter((a) => a.is("array") || a.is("object")).map((a) => [a.key(), a])).values()];
}

function isRoutesPosition(use: SgNode): boolean {
  const parent = use.parent();
  if (!parent) return false;
  if (parent.is("pair") && ["routes", "children"].includes(parent.field("key")?.text() ?? "")) return true;
  if (use.is("shorthand_property_identifier") && ["routes", "children"].includes(use.text())) return true;
  if (parent.is("arguments")) return apiOf(parent.parent()?.field("function"))?.name === "defineRoutes";
  return false;
}

/** Every route definition written in `node`'s subtree, outermost first. */
export function findRoutes(node: SgNode): Route[] {
  const out = new Map<string, Route>();
  const visit = (entries: SgNode[], parent: SgNode | null) => {
    for (const entry of entries) {
      const object = routeObject(entry);
      if (!object || out.has(object.key())) continue;
      const route = routeFromObject(object, parent);
      out.set(object.key(), route);
      visit(route.childNodes, object);
    }
  };
  for (const array of routeArrays(node)) visit(array.is("array") ? elementsOf(array) : [array], null);
  return [...out.values()]
    .filter((r) => node.contains(r.node) || node.key() === r.node.key())
    .sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** The route config object `node` is or sits in, or null. */
export function routeOf(node: SgNode): Route | null {
  for (const candidate of [node, ...node.ancestors()]) {
    if (!candidate.is("object")) continue;
    const route = findRoutes(candidate.getRoot().root()).find((r) => r.node.key() === candidate.key());
    if (route) return route;
  }
  return null;
}

/**
 * A route's full paths: its own joined onto its ancestors' (`/users` +
 * `/:id` → `/users/:id`). Null when any of them isn't a string literal.
 */
export function fullPathsOf(route: Route): string[] | null {
  const chain: Route[] = [route];
  for (let parent = route.parentNode; parent; ) {
    const found = routeOf(parent);
    if (!found) break;
    chain.unshift(found);
    parent = found.parentNode;
  }
  let paths = [""];
  for (const r of chain) {
    if (r.paths === null) return null;
    if (r.paths.length === 0) continue;
    paths = paths.flatMap((base) => r.paths!.map((p) => join(base, p)));
  }
  return paths.map((p) => p || "/");
}

function join(base: string, path: string): string {
  const joined = `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
  return joined === "/" ? "/" : joined.replace(/\/+$/, "");
}

// ---- Links and navigation -------------------------------------------------------------

/** A link: an `<a href>`. */
export interface Link {
  node: SgNode;
  hrefNode: SgNode | null;
  /** Attributes by name, each the attribute node. */
  attributes: Map<string, SgNode>;
}

export function findLinks(node: SgNode): Link[] {
  return node
    .findAll({ rule: { any: [{ kind: "jsx_element" }, { kind: "jsx_self_closing_element" }] } })
    .filter((el) => {
      const tag = el.is("jsx_element") ? el.field("open_tag")?.field("name") : el.field("name");
      return tag?.text() === "a" && attributesOf(el).has("href");
    })
    .map((el) => {
      const attributes = attributesOf(el);
      return { node: el, hrefNode: attributeValue(attributes.get("href")!), attributes };
    });
}

/** A navigation: a call of `useNavigate()`'s function. */
export interface Navigation {
  node: SgNode;
  /** Where to: the first argument. */
  toNode: SgNode | null;
  /** The options argument. */
  optionsNode: SgNode | null;
}

export function findNavigations(node: SgNode): Navigation[] {
  const out: Navigation[] = [];
  for (const { node: hook } of findApiCalls(node, ["useNavigate"])) {
    const parent = hook.parent();
    if (parent?.is("call_expression") && parent.field("function")?.key() === hook.key()) {
      // useNavigate()("/x")
      if (node.contains(parent)) out.push(navigationCall(parent));
      continue;
    }
    const name = parent?.is("variable_declarator") ? parent.field("name") : null;
    if (!name?.is("identifier")) continue;
    for (const use of usesOf(name)) {
      const call = use.parent();
      if (call?.is("call_expression") && call.field("function")?.key() === use.key() && node.contains(call)) {
        out.push(navigationCall(call));
      }
    }
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function navigationCall(call: SgNode): Navigation {
  const [to, options] = args(call);
  return { node: call, toNode: to ?? null, optionsNode: options ?? null };
}

/** A route param read: `params.id` on `useParams()`'s result, or `const { id } = useParams()`. */
export interface ParamRead {
  node: SgNode;
  name: string;
}

export function findParamReads(node: SgNode): ParamRead[] {
  const out: ParamRead[] = [];
  for (const { node: hook } of findApiCalls(node, ["useParams"])) {
    const parent = hook.parent();
    if (parent?.is("member_expression") && parent.field("object")?.key() === hook.key()) {
      out.push({ node: parent, name: parent.field("property")!.text() });
      continue;
    }
    const pattern = parent?.is("variable_declarator") ? parent.field("name") : null;
    if (pattern?.is("identifier")) {
      for (const use of usesOf(pattern)) {
        const member = use.parent();
        if (member?.is("member_expression") && member.field("object")?.key() === use.key()) {
          out.push({ node: member, name: member.field("property")!.text() });
        } else if (member?.is("subscript_expression") && member.field("index")?.is("string")) {
          out.push({ node: member, name: unquote(member.field("index")!.text()) });
        }
      }
    } else if (pattern?.is("object_pattern")) {
      for (const entry of pattern.children()) {
        if (entry.is("shorthand_property_identifier_pattern")) out.push({ node: entry, name: entry.text() });
        else if (entry.is("pair_pattern")) out.push({ node: entry, name: unquote(entry.field("key")!.text()) });
      }
    }
  }
  return out.filter((r) => node.contains(r.node)).sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

// ---- Data -----------------------------------------------------------------------------

/** A cached query: `query(fn, key)`. */
export interface Query {
  node: SgNode;
  fnNode: SgNode | null;
  /** The cache key argument. */
  keyNode: SgNode | null;
  /** The literal key, when it is a string. */
  key: string | null;
}

export function findQueries(node: SgNode): Query[] {
  return findApiCalls(node, ["query"]).map(({ node: call }) => {
    const [fn, key] = args(call);
    return { node: call, fnNode: fn ?? null, keyNode: key ?? null, key: key?.is("string") ? unquote(key.text()) : null };
  });
}

/** Any use of the router's `name` export in `node`'s subtree: calls, tags, or passed values. */
export function findApiUses(node: SgNode, name: string): ApiRef[] {
  return node
    .findAll({ rule: { any: [{ kind: "identifier" }, { kind: "member_expression" }] } })
    .map((n) => apiOf(n))
    .filter((api): api is ApiRef => !!api && api.name === name)
    .filter((api) => !api.node.parent()?.is("import_specifier"));
}
