import type { SgNode } from "codemod/ast-grep";
import {
  apiOf,
  args,
  attributesOf,
  attributeValue,
  declaratorOf,
  findApiCalls,
  findApiElements,
  type ApiRef,
  unquote,
  usesOf,
} from "./bindings.ts";

// ---- Object literals ------------------------------------------------------------------

/** An object literal's properties by key: the value node (the key itself for `{ children }`). */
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

export const ROUTER_COMPONENTS = ["Router", "HashRouter", "MemoryRouter", "StaticRouter"] as const;

/** A router: a `<Router>`, `<HashRouter>`, `<MemoryRouter>` or `<StaticRouter>` element. */
export interface Router {
  node: SgNode;
  /** `Router`, `HashRouter`, `MemoryRouter` or `StaticRouter`. */
  api: string;
  /** The element's attributes by name: the value, or the attribute itself when it has none. */
  options: Map<string, SgNode>;
  /** The `root` component. */
  rootNode: SgNode | null;
  /** The routes expression child (`<Router>{routes}</Router>`), when routes are config objects. */
  routesNode: SgNode | null;
  /** The `<Route>` elements written directly inside. */
  routeElementNodes: SgNode[];
}

export function findRouters(node: SgNode): Router[] {
  return findApiElements(node, ROUTER_COMPONENTS).map(({ node: element, api }) => {
    const options = new Map<string, SgNode>();
    for (const [name, attr] of attributesOf(element)) options.set(name, attributeValue(attr) ?? attr);
    const children = element.is("jsx_element") ? element.children().slice(1, -1) : [];
    const expression = children.find((c) => c.is("jsx_expression"));
    return {
      node: element,
      api: api.name,
      options,
      rootNode: options.get("root") ?? null,
      routesNode: expression?.children().find((n) => n.isNamed() && !n.is("comment")) ?? null,
      routeElementNodes: children.filter((c) => isRouteElement(c)),
    };
  });
}

// ---- Routes ---------------------------------------------------------------------------

/** A route definition: a `<Route>` element or a config object. */
export interface Route {
  node: SgNode;
  form: "element" | "object";
  /** The `path` value: a string, an array of strings, or any expression. */
  pathNode: SgNode | null;
  /** The literal paths, or null when `path` isn't string literals. `[]` for a pathless layout. */
  paths: string[] | null;
  componentNode: SgNode | null;
  /** `preload`, or its older name `load`. */
  preloadNode: SgNode | null;
  matchFiltersNode: SgNode | null;
  infoNode: SgNode | null;
  /** The nested routes' nodes. */
  childNodes: SgNode[];
  /** The enclosing route's node, or null at the top. */
  parentNode: SgNode | null;
}

function isRouteElement(node: SgNode): boolean {
  const tag = node.is("jsx_element") ? node.field("open_tag")?.field("name") : node.is("jsx_self_closing_element") ? node.field("name") : null;
  return !!tag && apiOf(tag)?.name === "Route";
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

function routeFromElement(element: SgNode): Route {
  const attrs = attributesOf(element);
  const value = (name: string) => {
    const attr = attrs.get(name);
    return attr ? attributeValue(attr) : null;
  };
  const children = element.is("jsx_element") ? element.children().filter(isRouteElement) : [];
  const parent = element.parent();
  return {
    node: element,
    form: "element",
    pathNode: value("path"),
    paths: literalPaths(value("path")),
    componentNode: value("component"),
    preloadNode: value("preload") ?? value("load"),
    matchFiltersNode: value("matchFilters"),
    infoNode: value("info"),
    childNodes: children,
    parentNode: parent && isRouteElement(parent) ? parent : null,
  };
}

function routeFromObject(object: SgNode, parentNode: SgNode | null): Route {
  const props = propsOf(object);
  const children = props.get("children");
  const childValue = children ? resolveValue(children) : null;
  const childNodes = !childValue ? [] : childValue.is("array") ? elementsOf(childValue) : childValue.is("object") ? [childValue] : [];
  return {
    node: object,
    form: "object",
    pathNode: props.get("path") ?? null,
    paths: literalPaths(props.get("path") ?? null),
    componentNode: props.get("component") ?? null,
    preloadNode: props.get("preload") ?? props.get("load") ?? null,
    matchFiltersNode: props.get("matchFilters") ?? null,
    infoNode: props.get("info") ?? null,
    childNodes: childNodes.filter((n) => n.is("object")),
    parentNode,
  };
}

/** Route arrays in `node`'s subtree: `<Router>{routes}</Router>`, and arrays passed there or as `children`. */
function routeArrays(node: SgNode): SgNode[] {
  const arrays: SgNode[] = [];
  for (const router of findRouters(node)) if (router.routesNode) arrays.push(resolveValue(router.routesNode));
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
  if (parent.is("pair") && parent.field("key")?.text() === "children") return true;
  if (use.is("shorthand_property_identifier") && use.text() === "children") return true;
  if (parent.is("jsx_expression")) {
    const tag = parent.parent()?.field("open_tag")?.field("name");
    return !!tag && ROUTER_COMPONENTS.some((n) => apiOf(tag)?.name === n);
  }
  return false;
}

/** Every route definition written in `node`'s subtree, outermost first. */
export function findRoutes(node: SgNode): Route[] {
  const out = new Map<string, Route>();
  for (const { node: element } of findApiElements(node, ["Route"])) out.set(element.key(), routeFromElement(element));
  const visit = (entries: SgNode[], parent: SgNode | null) => {
    for (const entry of entries) {
      const object = resolveValue(entry);
      if (!object.is("object") || out.has(object.key())) continue;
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

/** The route `node` is (an element or config object) or sits in, or null. */
export function routeOf(node: SgNode): Route | null {
  for (const candidate of [node, ...node.ancestors()]) {
    if (candidate.is("jsx_element") || candidate.is("jsx_self_closing_element")) {
      if (isRouteElement(candidate)) return routeFromElement(candidate);
    } else if (candidate.is("object")) {
      const route = findRoutes(candidate.getRoot().root()).find((r) => r.node.key() === candidate.key());
      if (route) return route;
    }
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

/** A link: an `<A>`. */
export interface Link {
  node: SgNode;
  api: "A";
  hrefNode: SgNode | null;
  /** Attributes by name, each the attribute node. */
  attributes: Map<string, SgNode>;
}

export function findLinks(node: SgNode): Link[] {
  return findApiElements(node, ["A"]).map(({ node: element }) => {
    const attributes = attributesOf(element);
    const href = attributes.get("href");
    return { node: element, api: "A", hrefNode: href ? attributeValue(href) : null, attributes };
  });
}

/** A navigation: a call of `useNavigate()`'s function, or a `<Navigate>`. */
export interface Navigation {
  node: SgNode;
  kind: "call" | "element";
  /** Where to: the first argument, or `<Navigate href>`. */
  toNode: SgNode | null;
  /** The options argument, or `<Navigate state>`'s value. */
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
  for (const { node: element } of findApiElements(node, ["Navigate"])) {
    const attrs = attributesOf(element);
    const href = attrs.get("href");
    const state = attrs.get("state");
    out.push({
      node: element,
      kind: "element",
      toNode: href ? attributeValue(href) : null,
      optionsNode: state ? attributeValue(state) : null,
    });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function navigationCall(call: SgNode): Navigation {
  const [to, options] = args(call);
  return { node: call, kind: "call", toNode: to ?? null, optionsNode: options ?? null };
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

/** A cached query: `query(fn, key)`, or its older name `cache(fn, key)`. */
export interface Query {
  node: SgNode;
  api: "query" | "cache";
  fnNode: SgNode | null;
  /** The cache key argument. */
  keyNode: SgNode | null;
  /** The literal key, when it is a string. */
  key: string | null;
}

export function findQueries(node: SgNode): Query[] {
  return findApiCalls(node, ["query", "cache"]).map(({ node: call, api }) => {
    const [fn, key] = args(call);
    return {
      node: call,
      api: api.name as Query["api"],
      fnNode: fn ?? null,
      keyNode: key ?? null,
      key: key?.is("string") ? unquote(key.text()) : null,
    };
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
