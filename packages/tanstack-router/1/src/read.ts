import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import {
  firstArgument,
  innermostCallee,
  languageOf,
  propertyOf,
  propertyValue,
  routerApiOf,
  stringNode,
  stringValue,
} from "./bindings.ts";
import type { RouterAdapterApi } from "./adapter.ts";

export type DefinitionKind = "file" | "lazy-file" | "root" | "code" | "lazy-code";

/** A route made by a router call in code: file routes, the root route and code-based routes. */
export interface RouteDefinition {
  /** The whole call, e.g. `createFileRoute('/posts')({...})`. */
  node: SgNode;
  kind: DefinitionKind;
  /** The id literal of a file route; null otherwise. */
  id: string | null;
  idNode: SgNode | null;
  /** The options object, when written inline. */
  optionsNode: SgNode | null;
  /** For a code-based route: its `path` (or `id`) option. */
  path: string | null;
  /** For a code-based route: what `getParentRoute` returns. */
  parentNode: SgNode | null;
}

const KINDS: Record<string, DefinitionKind> = {
  createFileRoute: "file",
  createLazyFileRoute: "lazy-file",
  createRootRoute: "root",
  createRootRouteWithContext: "root",
  createRoute: "code",
  createLazyRoute: "lazy-code",
};

function isOuterCall(call: SgNode): boolean {
  const parent = call.parent();
  return !(parent?.kind() === "call_expression" && parent.field("function")?.equals(call));
}

/** Every route definition inside `node`. */
export function findRouteDefinitions(node: SgNode): RouteDefinition[] {
  const out: RouteDefinition[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    if (!isOuterCall(call)) continue;
    const { callee, inner } = innermostCallee(call);
    const kind = KINDS[routerApiOf(callee) ?? ""];
    if (!kind) continue;
    const curried = !inner.equals(call);
    const options = curried ? firstArgument(call) : kind === "code" ? firstArgument(call) : kind === "root" ? firstArgument(call) : null;
    const idNode = kind === "file" || kind === "lazy-file" || kind === "lazy-code" ? stringNode(firstArgument(inner)) : null;
    const optionsNode = options?.kind() === "object" ? options : null;
    const pathNode = kind === "code" ? propertyValue(propertyOf(optionsNode, "path") ?? propertyOf(optionsNode, "id")) : null;
    const parentFn = kind === "code" ? propertyValue(propertyOf(optionsNode, "getParentRoute")) : null;
    out.push({
      node: call,
      kind,
      id: stringValue(idNode),
      idNode,
      optionsNode,
      path: stringValue(pathNode),
      parentNode: parentFn ? returnedValue(parentFn) : null,
    });
  }
  return out;
}

function returnedValue(fn: SgNode): SgNode | null {
  if (fn.kind() === "arrow_function") {
    const body = fn.field("body");
    if (body && body.kind() !== "statement_block") return body;
    return body?.find({ rule: { kind: "return_statement" } })?.children().find((c) => c.isNamed()) ?? null;
  }
  return fn.find({ rule: { kind: "return_statement" } })?.children().find((c) => c.isNamed()) ?? null;
}

/** The value of one of a route's options (`loader`, `validateSearch`, `component`...), or null. */
export function routeOptionOf(definition: RouteDefinition, name: string): SgNode | null {
  return propertyValue(propertyOf(definition.optionsNode, name));
}

export interface Loader {
  /** The `loader` function (or value). */
  node: SgNode;
  /** The route definition call. */
  routeNode: SgNode;
  routeId: string | null;
  /** `loaderDeps`, when the route declares them. */
  depsNode: SgNode | null;
  /** `beforeLoad`, when the route declares it. */
  beforeLoadNode: SgNode | null;
}

/** Every route loader inside `node`. */
export function findLoaders(node: SgNode): Loader[] {
  return findRouteDefinitions(node).flatMap((def) => {
    const loader = routeOptionOf(def, "loader");
    if (!loader) return [];
    return [{ node: loader, routeNode: def.node, routeId: def.id ?? def.path, depsNode: routeOptionOf(def, "loaderDeps"), beforeLoadNode: routeOptionOf(def, "beforeLoad") }];
  });
}

export interface SearchValidator {
  /** The `validateSearch` value: a function, or a schema (zod, valibot, arktype...). */
  node: SgNode;
  routeNode: SgNode;
  routeId: string | null;
  /** `search.middlewares`, when the route declares them. */
  middlewaresNode: SgNode | null;
}

export interface BeforeLoad {
  /** The `beforeLoad` function (or value). */
  node: SgNode;
  /** The route definition call. */
  routeNode: SgNode;
  routeId: string | null;
}

/** Every route's `beforeLoad` inside `node`: what runs before the route and its children load. */
export function findBeforeLoads(node: SgNode): BeforeLoad[] {
  return findRouteDefinitions(node).flatMap((def) => {
    const beforeLoad = routeOptionOf(def, "beforeLoad");
    return beforeLoad ? [{ node: beforeLoad, routeNode: def.node, routeId: def.id ?? def.path }] : [];
  });
}

/** Every route's search param validation inside `node`. */
export function findSearchValidators(node: SgNode): SearchValidator[] {
  return findRouteDefinitions(node).flatMap((def) => {
    const v = routeOptionOf(def, "validateSearch");
    if (!v) return [];
    const search = routeOptionOf(def, "search");
    return [{ node: v, routeNode: def.node, routeId: def.id ?? def.path, middlewaresNode: propertyValue(propertyOf(search, "middlewares")) }];
  });
}

export type NavigationKind = "link" | "navigate-component" | "navigate" | "redirect" | "link-options";

/** A place that names a route to go to. */
export interface Navigation {
  /** The JSX element or the call. */
  node: SgNode;
  kind: NavigationKind;
  /** The literal `to`, or null when it's computed or absent. */
  to: string | null;
  /** The `to` value as written (a literal, or an expression). */
  toNode: SgNode | null;
  from: string | null;
  fromNode: SgNode | null;
  paramsNode: SgNode | null;
  searchNode: SgNode | null;
  hashNode: SgNode | null;
}

function jsxAttribute(element: SgNode, name: string): SgNode | null {
  const attr = element.findAll({ rule: { kind: "jsx_attribute" } }).find(
    (a) => a.children()[0]?.text() === name && (a.parent()?.equals(element) ?? false),
  );
  if (!attr) return null;
  return attr.children().find((c, i) => i > 0 && c.isNamed()) ?? null;
}

function jsxValue(value: SgNode | null): SgNode | null {
  if (value?.kind() === "jsx_expression") return value.children().find((c) => c.isNamed()) ?? null;
  return value;
}

/** Whether `node` is (an alias of) what a router hook returned: `const navigate = useNavigate()`. */
function bindsResultOf(node: SgNode, apis: readonly string[]): boolean {
  if (node.kind() !== "identifier") return false;
  let def: SgNode | undefined;
  try {
    def = symbols(languageOf(node.getRoot().filename())).definition.get(node)?.[0]?.node;
  } catch {
    return false;
  }
  const declarator = def && [def, ...def.ancestors()].find((n) => n.kind() === "variable_declarator");
  const init = declarator?.field("value");
  if (!init || init.kind() !== "call_expression") return false;
  return apis.includes(routerApiOf(innermostCallee(init).callee) ?? "");
}

/** Whether a JSX tag is a component made with the adapter's `createLink()`. */
function isCreatedLink(tag: SgNode, api: RouterAdapterApi): boolean {
  return bindsResultOf(tag, [api.createLink]);
}

function navigationFromOptions(node: SgNode, kind: NavigationKind, options: SgNode | null): Navigation {
  const get = (key: string) => propertyValue(propertyOf(options, key));
  const toNode = get("to");
  const fromNode = get("from");
  return {
    node, kind, to: stringValue(toNode), toNode, from: stringValue(fromNode), fromNode,
    paramsNode: get("params"), searchNode: get("search"), hashNode: get("hash"),
  };
}

/**
 * Every navigation inside `node`: the adapter's link component, links made with its
 * `createLink()`, its navigating component, `navigate()` from its navigate hook,
 * `router.navigate()`, `redirect()` and `linkOptions()`.
 */
export function findNavigations(node: SgNode, api: RouterAdapterApi): Navigation[] {
  const out: Navigation[] = [];
  const hasJsx = languageOf(node.getRoot().filename()) !== "typescript";
  const elements = hasJsx ? node.findAll({ rule: { any: [{ kind: "jsx_self_closing_element" }, { kind: "jsx_opening_element" }] } }) : [];
  for (const element of elements) {
    const tag = element.field("name") ?? element.children().find((c) => c.isNamed());
    if (!tag) continue;
    const named = routerApiOf(tag);
    const kind: NavigationKind | null = named === api.link ? "link" : named === api.navigateComponent ? "navigate-component" : isCreatedLink(tag, api) ? "link" : null;
    if (!kind) continue;
    const toNode = jsxValue(jsxAttribute(element, "to"));
    const fromNode = jsxValue(jsxAttribute(element, "from"));
    const target = element.kind() === "jsx_opening_element" ? element.parent()! : element;
    out.push({
      node: target, kind, to: stringValue(toNode), toNode, from: stringValue(fromNode), fromNode,
      paramsNode: jsxValue(jsxAttribute(element, "params")),
      searchNode: jsxValue(jsxAttribute(element, "search")),
      hashNode: jsxValue(jsxAttribute(element, "hash")),
    });
  }
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee) continue;
    const named = routerApiOf(callee);
    if (named === "redirect") out.push(navigationFromOptions(call, "redirect", firstArgument(call)));
    else if (named === "linkOptions") out.push(navigationFromOptions(call, "link-options", firstArgument(call)));
    else if (callee.kind() === "identifier" && bindsResultOf(callee, [api.navigateHook])) out.push(navigationFromOptions(call, "navigate", firstArgument(call)));
    else if (callee.kind() === "member_expression" && callee.field("property")?.text() === "navigate") {
      const object = callee.field("object");
      if (object && bindsResultOf(object, [api.routerHook, "createRouter"])) out.push(navigationFromOptions(call, "navigate", firstArgument(call)));
    }
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** The name of an adapter hook that reads a route's data. */
export type RouteHook = string;

/** A read of one route's data through a hook. */
export interface RouteRead {
  /** The hook call. */
  node: SgNode;
  hook: RouteHook;
  /**
   * The route it reads: from `{ from }`, a `Route.useX()` in a route file,
   * or `getRouteApi('<id>').useX()`. Null when it's computed or `strict: false`.
   */
  routeId: string | null;
  /** The node naming the route (the `from` value, the `Route` object, or the `getRouteApi` id). */
  routeNode: SgNode | null;
  /** `select`, when given. */
  selectNode: SgNode | null;
  /** `strict: false` reads from whichever route matched. */
  strict: boolean;
}

/** The id a `Route` value means: a definition in this or another file, or `getRouteApi('<id>')`. */
function routeIdOfValue(value: SgNode): string | null {
  if (value.kind() === "call_expression") {
    const api = routerApiOf(value.field("function"));
    if (api === "getRouteApi") return stringValue(firstArgument(value));
    const def = findRouteDefinitions(value).find((d) => d.node.equals(value));
    return def ? (def.id ?? def.path) : null;
  }
  if (value.kind() !== "identifier") return null;
  let def: SgNode | undefined;
  try {
    def = symbols(languageOf(value.getRoot().filename())).definition.get(value)?.[0]?.node;
  } catch {
    return null;
  }
  const declarator = def && [def, ...def.ancestors()].find((n) => n.kind() === "variable_declarator");
  const init = declarator?.field("value");
  return init ? routeIdOfValue(init) : null;
}

/** Every read of route data inside `node` through `hooks` (default: all of the adapter's route hooks). */
export function findRouteReads(node: SgNode, api: RouterAdapterApi, hooks: readonly RouteHook[] = api.routeHooks): RouteRead[] {
  const out: RouteRead[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee) continue;
    const options = firstArgument(call);
    const get = (key: string) => propertyValue(propertyOf(options, key));
    const strictNode = get("strict");
    const strict = strictNode?.kind() !== "false";
    const api = routerApiOf(callee);
    if (api && (hooks as readonly string[]).includes(api)) {
      const fromNode = get("from");
      out.push({ node: call, hook: api as RouteHook, routeId: stringValue(fromNode), routeNode: fromNode, selectNode: get("select"), strict });
      continue;
    }
    if (callee.kind() !== "member_expression") continue;
    const method = callee.field("property")?.text();
    if (!method || !(hooks as readonly string[]).includes(method)) continue;
    const object = callee.field("object")!;
    const routeId = routeIdOfValue(object);
    if (routeId === null && !(object.kind() === "call_expression" && routerApiOf(object.field("function")) === "getRouteApi")) continue;
    out.push({ node: call, hook: method as RouteHook, routeId, routeNode: object, selectNode: get("select"), strict: true });
  }
  return out;
}
