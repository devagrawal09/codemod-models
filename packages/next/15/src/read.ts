// The read side: what a file is to Next.js and what it declares.
import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { routeForHref, type RouteFile, type RouteFileKind } from "./paths.ts";
import {
  appOf,
  boundaryFile,
  findApps,
  routeFileOf,
  routeFiles,
  type BoundaryKind,
  type NextApp,
  type NextOptions,
} from "./project.ts";
import {
  directivesOf,
  enclosingFunction,
  fileOf,
  findExports,
  hasDirective,
  isFunction,
  isNextApi,
  languageOf,
  nextImportOf,
  parseFile,
  stringValue,
} from "./syntax.ts";

// -------------------------------------------------------------- routes ---

/** A route file and the app it is in. */
export type Route = RouteFile & { app: string };

function withApp(route: RouteFile, app: NextApp): Route {
  return { ...route, app: app.dir };
}

/** The route file `node`'s file is (a page, layout, route handler, `_app`...), or null. */
export function routeOf(node: SgNode | string, options: NextOptions = {}): Route | null {
  const file = typeof node === "string" ? node : fileOf(node);
  const app = appOf(file, options);
  const route = routeFileOf(file, app);
  return route ? withApp(route, app) : null;
}

/**
 * Every route file of the app `node` is in (or of every Next.js app, with
 * no node), app router first. `kinds` keeps some: `["page", "route"]`.
 */
export function findRoutes(
  node?: SgNode | string,
  options: NextOptions & { kinds?: readonly RouteFileKind[] } = {},
): Route[] {
  const apps = node === undefined
    ? findApps(options)
    : [appOf(typeof node === "string" ? node : fileOf(node), options)];
  const out: Route[] = [];
  for (const app of apps) {
    for (const route of routeFiles(app)) {
      if (!options.kinds || options.kinds.includes(route.kind)) out.push(withApp(route, app));
    }
  }
  return out;
}

/**
 * The files of `kind` that wrap a route, outermost first: its layouts
 * (`kind: "layout"`), or its `loading`, `error`, `not-found`, `template`
 * boundaries. A slot's own files and the main tree's both count for a
 * route in a slot. App router only; pages routes get `[]`.
 */
export function segmentFilesOf(route: Route, kind: RouteFileKind = "layout", options: NextOptions = {}): Route[] {
  if (route.router !== "app") return [];
  const all = findRoutes(route.file, { ...options, kinds: [kind] });
  const raws = route.segments.map((s) => s.raw);
  return all
    .filter((candidate) => {
      const prefix = candidate.segments.map((s) => s.raw);
      return candidate.file !== route.file
        && prefix.length <= raws.length
        && prefix.every((raw, i) => raws[i] === raw);
    })
    .sort((a, b) => a.segments.length - b.segments.length);
}

/** The layouts around a route, root layout first. */
export function layoutsOf(route: Route, options: NextOptions = {}): Route[] {
  return segmentFilesOf(route, "layout", options);
}

/** The page or route handler a literal href goes to in `node`'s app, or null. */
export function routeForLink(node: SgNode, href: string, options: NextOptions = {}): Route | null {
  if (!href.startsWith("/")) return null;
  const routes = findRoutes(node, { ...options, kinds: ["page", "route", "api"] });
  return routeForHref(routes.filter((r) => r.slot === null), href);
}

// ---------------------------------------------------- module boundaries ---

/** `"use client"` at the top of the file: everything it exports runs on the client too. */
export function isClientModule(node: SgNode): boolean {
  return hasDirective(node.getRoot().root(), "use client");
}

/** `"use server"` at the top of the file: everything it exports is a server action. */
export function isServerActionModule(node: SgNode): boolean {
  return hasDirective(node.getRoot().root(), "use server");
}

export interface ServerAction {
  /** The function. */
  node: SgNode;
  /** Its name, or null for an inline anonymous action. */
  name: string | null;
  nameNode: SgNode | null;
  /** `"module"`: exported from a `"use server"` file. `"inline"`: a function with its own `"use server"`. */
  declared: "module" | "inline";
}

/** Every server action in `node`'s subtree. */
export function findServerActions(node: SgNode): ServerAction[] {
  const out: ServerAction[] = [];
  const root = node.getRoot().root();
  const within = (n: SgNode) => n.range().start.index >= node.range().start.index && n.range().end.index <= node.range().end.index;
  if (isServerActionModule(root)) {
    for (const exp of findExports(root)) {
      if (exp.functionNode && within(exp.functionNode)) {
        out.push({ node: exp.functionNode, name: exp.name, nameNode: exp.nameNode, declared: "module" });
      }
    }
  }
  for (const fn of node.findAll({ rule: { any: [{ kind: "function_declaration" }, { kind: "arrow_function" }, { kind: "function_expression" }] } })) {
    if (!hasDirective(fn, "use server")) continue;
    const nameNode = fn.field("name") ?? (fn.parent()?.kind() === "variable_declarator" ? fn.parent()!.field("name") : null);
    out.push({ node: fn, name: nameNode?.text() ?? null, nameNode, declared: "inline" });
  }
  return out;
}

/** `"use cache"` functions and files: `{ node, profile }` where profile is `"remote"` for `"use cache: remote"`. */
export function findCachedFunctions(node: SgNode): { node: SgNode; profile: string | null }[] {
  const out: { node: SgNode; profile: string | null }[] = [];
  const root = node.getRoot().root();
  const top = directivesOf(root).find((d) => d.value.startsWith("use cache"));
  if (top) out.push({ node: root, profile: top.value.split(":")[1]?.trim() ?? null });
  for (const fn of node.findAll({ rule: { any: [{ kind: "function_declaration" }, { kind: "arrow_function" }, { kind: "function_expression" }] } })) {
    const d = directivesOf(fn).find((x) => x.value.startsWith("use cache"));
    if (d) out.push({ node: fn, profile: d.value.split(":")[1]?.trim() ?? null });
  }
  return out;
}

// ------------------------------------------------------ route exports ---

export type HttpMethod = "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS";
const METHODS: readonly HttpMethod[] = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];

export interface RouteHandler {
  /** The handler function; null when the export isn't one we can see (a re-export). */
  node: SgNode | null;
  method: HttpMethod | "*";
  /** The export statement. */
  exportNode: SgNode;
  router: "app" | "pages";
}

/**
 * The HTTP handlers of a route file: an app router `route.ts`'s `GET`,
 * `POST`... exports, or a pages API route's default export (`method: "*"`).
 */
export function findRouteHandlers(node: SgNode, options: NextOptions = {}): RouteHandler[] {
  const route = routeOf(node, options);
  if (route?.kind === "route") {
    return findExports(node)
      .filter((e) => (METHODS as readonly string[]).includes(e.name))
      .map((e) => ({ node: e.functionNode, method: e.name as HttpMethod, exportNode: e.node, router: "app" as const }));
  }
  if (route?.kind === "api") {
    const def = findExports(node).find((e) => e.name === "default");
    return def ? [{ node: def.functionNode, method: "*", exportNode: def.node, router: "pages" }] : [];
  }
  return [];
}

/** The component a page, layout or special file renders: its default export's function, or null. */
export function componentOf(node: SgNode): SgNode | null {
  return findExports(node).find((e) => e.name === "default")?.functionNode ?? null;
}

export type DataFetchingKind =
  | "getServerSideProps"
  | "getStaticProps"
  | "getStaticPaths"
  | "getInitialProps"
  | "generateStaticParams";

export interface DataFetching {
  /** The function. */
  node: SgNode | null;
  kind: DataFetchingKind;
  /** The export statement, or the `Page.getInitialProps = ...` assignment. */
  declarationNode: SgNode;
}

/** The data functions a route file declares. */
export function findDataFetching(node: SgNode): DataFetching[] {
  const kinds: readonly DataFetchingKind[] = ["getServerSideProps", "getStaticProps", "getStaticPaths", "generateStaticParams"];
  const out: DataFetching[] = findExports(node)
    .filter((e) => (kinds as readonly string[]).includes(e.name))
    .map((e) => ({ node: e.functionNode, kind: e.name as DataFetchingKind, declarationNode: e.node }));
  for (const assignment of node.getRoot().root().findAll({ rule: { pattern: "$C.getInitialProps = $F" } })) {
    const fn = assignment.getMatch("F");
    out.push({ node: isFunction(fn) ? fn : null, kind: "getInitialProps", declarationNode: assignment });
  }
  return out;
}

export type MetadataKind = "metadata" | "generateMetadata" | "viewport" | "generateViewport";

/** The metadata exports of an app router page or layout. */
export function findMetadata(node: SgNode): { node: SgNode | null; kind: MetadataKind; exportNode: SgNode }[] {
  const kinds: readonly string[] = ["metadata", "generateMetadata", "viewport", "generateViewport"];
  return findExports(node)
    .filter((e) => kinds.includes(e.name))
    .map((e) => ({ node: e.functionNode ?? e.valueNode, kind: e.name as MetadataKind, exportNode: e.node }));
}

const SEGMENT_CONFIG = ["dynamic", "dynamicParams", "revalidate", "fetchCache", "runtime", "preferredRegion", "maxDuration", "experimental_ppr"] as const;
export type SegmentConfigKey = (typeof SEGMENT_CONFIG)[number];

export interface SegmentConfig {
  /** The value. */
  node: SgNode | null;
  key: SegmentConfigKey;
  /** The value when it is a literal (string, number, boolean, array of them); undefined otherwise. */
  value: unknown;
  exportNode: SgNode;
}

/** Route segment config exports (`export const dynamic = "force-dynamic"`), and the pages router's `export const config`'s `runtime`. */
export function findSegmentConfig(node: SgNode): SegmentConfig[] {
  return findExports(node)
    .filter((e) => (SEGMENT_CONFIG as readonly string[]).includes(e.name))
    .map((e) => ({ node: e.valueNode, key: e.name as SegmentConfigKey, value: literalValue(e.valueNode), exportNode: e.node }));
}

/** A literal's value: strings, numbers, booleans, null, arrays and objects of them; undefined for anything else. */
export function literalValue(node: SgNode | null | undefined): unknown {
  if (!node) return undefined;
  const s = stringValue(node);
  if (s !== null) return s;
  switch (node.kind()) {
    case "number":
      return Number(node.text().replace(/_/g, ""));
    case "true":
      return true;
    case "false":
      return false;
    case "null":
      return null;
    case "unary_expression": {
      const v = literalValue(node.child(1));
      return node.child(0)?.text() === "-" && typeof v === "number" ? -v : undefined;
    }
    case "array": {
      const items = node.children().filter((c) => c.isNamed() && c.kind() !== "comment").map(literalValue);
      return items.some((v) => v === undefined) ? undefined : items;
    }
    case "object": {
      const out: Record<string, unknown> = {};
      for (const pair of node.children().filter((c) => c.isNamed() && c.kind() !== "comment")) {
        if (pair.kind() !== "pair") return undefined;
        const key = pair.field("key")!;
        const value = literalValue(pair.field("value"));
        if (value === undefined) return undefined;
        out[stringValue(key) ?? key.text()] = value;
      }
      return out;
    }
    case "as_expression":
    case "satisfies_expression":
      return literalValue(node.child(0));
    case "parenthesized_expression":
      return literalValue(node.child(1));
  }
  return undefined;
}

// ------------------------------------------------------- request APIs ---

export type RequestApi = "cookies" | "headers" | "draftMode" | "params" | "searchParams" | "connection";

export interface RequestApiUse {
  /** The call (`cookies()`), or the read of the prop (`params` in `params.slug`, `{ params }`). */
  node: SgNode;
  api: RequestApi;
  /**
   * `"awaited"`: awaited, given to `use()`, `.then()` or an awaited
   * `Promise.all`. `"read"`: read without awaiting (`params.id`,
   * `const { id } = params`, `cookies().get()`), which still works on
   * Next.js 15 but is deprecated and warns. `"passed"`: handed on as it is (an argument, a return
   * value), so whoever gets it decides.
   */
  access: "awaited" | "read" | "passed";
  /** The function the use is in, or null at the top level. */
  functionNode: SgNode | null;
}

const PROMISE_COMBINATORS = /^Promise\.(all|allSettled|race|any)$/;

/** How a request API value is used; see `RequestApiUse.access`. */
function accessOf(node: SgNode, isCall: boolean): RequestApiUse["access"] {
  let current = node;
  let parent = current.parent();
  const up = () => {
    current = parent!;
    parent = current.parent();
  };
  while (parent && ["parenthesized_expression", "non_null_expression", "as_expression", "satisfies_expression"].includes(String(parent.kind()))) up();
  // [params, searchParams] in an awaited Promise.all(...)
  if (parent?.kind() === "array" && parent.parent()?.kind() === "arguments"
    && PROMISE_COMBINATORS.test(parent.parent()!.parent()?.field("function")?.text() ?? "")) {
    up();
    up();
    up();
    while (parent && parent.kind() === "parenthesized_expression") up();
  }
  if (!parent) return "passed";
  if (parent.kind() === "await_expression") return "awaited";
  if (parent.kind() === "member_expression" && parent.field("object")?.id() === current.id()) {
    return parent.field("property")?.text() === "then" ? "awaited" : "read";
  }
  // `use(params)`: React's, known by name only because this model doesn't know React.
  if (parent.kind() === "arguments" && /(^|\.)use$/.test(parent.parent()?.field("function")?.text() ?? "")) return "awaited";
  if (parent.kind() === "variable_declarator" && parent.field("value")?.id() === current.id()) {
    return isCall || parent.field("name")?.kind() !== "identifier" ? "read" : "passed";
  }
  if (parent.kind() === "spread_element") return "read";
  return "passed";
}

export interface RouteProps {
  /** The function Next.js calls with `params` and `searchParams`: a page, layout, metadata function or route handler. */
  functionNode: SgNode;
  /** Its local name (`Page`, `GET`), or null for an anonymous default export. */
  nameNode: SgNode | null;
  /** The parameter that takes them (the first; a route handler's second), or null when it has none. */
  paramNode: SgNode | null;
  /** That parameter's binding: an identifier (`props`) or an object pattern (`{ params }`). */
  patternNode: SgNode | null;
  /** That parameter's type, without the colon, or null when it has none. */
  typeNode: SgNode | null;
}

/**
 * The functions Next.js gives `params` and `searchParams` to in an app
 * router file, with the parameter that takes them and its type.
 */
export function findRouteProps(node: SgNode, options: NextOptions = {}): RouteProps[] {
  const file = fileOf(node);
  const app = appOf(file, options);
  const route = routeFileOf(file, app);
  // Generated metadata images receive async params but aren't normal page
  // routes: their URL/extension is determined by Next's metadata convention.
  const metadataImage = app.appDir && file.startsWith(app.appDir + "/")
    && /(?:^|\/)(?:opengraph-image|twitter-image|icon|apple-icon)\.(?:[jt]sx?)$/.test(file);
  if (route?.router !== "app" && !metadataImage) return [];
  const out: RouteProps[] = [];
  for (const e of findExports(node)) {
    if (!e.functionNode) continue;
    let arg: 0 | 1 | null = null;
    if (e.name === "default" && (metadataImage || route && ["page", "layout", "template", "default", "not-found"].includes(route.kind))) arg = 0;
    if (route && ["page", "layout"].includes(route.kind) && ["generateMetadata", "generateViewport"].includes(e.name)) arg = 0;
    if (route?.kind === "route" && (METHODS as readonly string[]).includes(e.name)) arg = 1;
    if (arg === null) continue;
    const fn = e.functionNode;
    const paramNode = fn.field("parameters")?.children().filter((c) => c.isNamed() && c.kind() !== "comment")[arg]
      ?? (arg === 0 ? fn.field("parameter") : null);
    const patternNode = !paramNode ? null
      : paramNode.kind() === "required_parameter" || paramNode.kind() === "optional_parameter" ? paramNode.field("pattern") : paramNode;
    const annotation = paramNode?.kind() === "required_parameter" || paramNode?.kind() === "optional_parameter" ? paramNode.field("type") : null;
    const typeNode = annotation?.children().find((c) => c.isNamed()) ?? null;
    out.push({ functionNode: fn, nameNode: e.nameNode, paramNode, patternNode, typeNode });
  }
  return out;
}

/**
 * Every use of the request-time APIs in `node`'s subtree: `cookies()`,
 * `headers()`, `draftMode()` (next/headers), `connection()` (next/server),
 * and reads of the `params` and `searchParams` Next.js passes to pages,
 * layouts, metadata functions and route handlers.
 */
export function findRequestApis(node: SgNode, options: NextOptions = {}): RequestApiUse[] {
  const out: RequestApiUse[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    const found = callee && nextImportOf(callee);
    if (!found) continue;
    const api = found.module === "next/headers" && ["cookies", "headers", "draftMode"].includes(found.imported)
      ? found.imported
      : found.module === "next/server" && found.imported === "connection" ? "connection" : null;
    if (api) out.push({ node: call, api: api as RequestApi, access: accessOf(call, true), functionNode: enclosingFunction(call) });
  }
  const within = (n: SgNode) => n.range().start.index >= node.range().start.index && n.range().end.index <= node.range().end.index;
  for (const { functionNode: fn, patternNode: pattern } of findRouteProps(node, options)) {
    if (!pattern) continue;
    if (pattern.kind() === "object_pattern") {
      // ({ params }) => params.slug: each read of the destructured name.
      for (const prop of pattern.children()) {
        const key = prop.kind() === "shorthand_property_identifier_pattern" ? prop : prop.kind() === "pair_pattern" ? prop.field("key") : null;
        const local = prop.kind() === "pair_pattern" ? prop.field("value") : prop;
        if (!key || !local || !["params", "searchParams"].includes(key.text())) continue;
        for (const use of readsOf(fn, local.text())) {
          if (within(use)) out.push({ node: use, api: key.text() as RequestApi, access: accessOf(use, false), functionNode: fn });
        }
      }
    } else if (pattern.kind() === "identifier") {
      // (props) => props.params.slug
      for (const use of fn.findAll({ rule: { pattern: `${pattern.text()}.$P` } })) {
        const p = use.field("property")?.text();
        if ((p === "params" || p === "searchParams") && within(use)) {
          out.push({ node: use, api: p, access: accessOf(use, false), functionNode: fn });
        }
      }
    }
  }
  return out;
}

function readsOf(fn: SgNode, name: string): SgNode[] {
  const body = fn.field("body");
  if (!body) return [];
  return body.findAll({ rule: { kind: "identifier", regex: `^${name}$` } }).filter((id) => {
    const parent = id.parent();
    return !(parent?.kind() === "variable_declarator" && parent.field("name")?.id() === id.id());
  });
}

// --------------------------------------------------------- navigation ---

export type NavigationKind =
  | "link" // <Link href="/x">
  | "push" // router.push("/x")
  | "replace"
  | "prefetch"
  | "redirect" // redirect("/x") from next/navigation
  | "permanentRedirect"
  | "responseRedirect" // NextResponse.redirect(new URL("/x", req.url))
  | "responseRewrite";

export interface Navigation {
  /** The string literal holding the path. */
  node: SgNode;
  href: string;
  kind: NavigationKind;
  /** `next/router` or `next/navigation` for a router call, the module of the API otherwise. */
  module: string;
}

/** The `next/router` or `next/navigation` module a router variable's `useRouter()` comes from, or null. */
function routerModule(object: SgNode): string | null {
  if (object.kind() === "call_expression") {
    const found = nextImportOf(object.field("function")!);
    return found?.imported === "useRouter" ? found.module : null;
  }
  if (object.kind() !== "identifier") return null;
  let declarator: SgNode | null | undefined;
  try {
    const def = symbols(languageOf(object)).definition.get(object)?.[0]?.node;
    declarator = def?.kind() === "variable_declarator" ? def : def?.parent();
  } catch {
    declarator = null;
  }
  const value = declarator?.kind() === "variable_declarator" ? declarator.field("value") : null;
  return value?.kind() === "call_expression" ? routerModule(value) : null;
}

/** The path string of an href value: `"/x"`, `` `/x` ``, `{ pathname: "/x" }`, `new URL("/x", base)`. */
function hrefString(value: SgNode | null | undefined): SgNode | null {
  if (!value) return null;
  if (value.kind() === "jsx_expression") return hrefString(value.child(1));
  if (stringValue(value) !== null) return value;
  if (value.kind() === "object") {
    const pair = value.children().find((c) => c.kind() === "pair" && (c.field("key")?.text() === "pathname"));
    return hrefString(pair?.field("value"));
  }
  if (value.kind() === "new_expression" && value.field("constructor")?.text() === "URL") {
    return hrefString(value.field("arguments")?.children().find((c) => c.isNamed()));
  }
  return null;
}

/** Every literal path the file navigates to through Next.js's APIs, in `node`'s subtree. */
export function findNavigations(node: SgNode): Navigation[] {
  const out: Navigation[] = [];
  const add = (value: SgNode | null | undefined, kind: NavigationKind, module: string) => {
    const str = hrefString(value);
    const href = stringValue(str);
    if (str && href !== null) out.push({ node: str, href, kind, module });
  };
  // The typescript grammar has no JSX kinds, and a rule naming them throws there.
  const tags = languageOf(node) === "typescript" ? [] : node.findAll({ rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }] } });
  for (const tag of tags) {
    if (!isNextApi(tag.field("name"), "next/link", "default")) continue;
    const href = tag.children().find((a) => a.kind() === "jsx_attribute" && a.child(0)?.text() === "href");
    add(href?.child(2), "link", "next/link");
  }
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function")!;
    const first = call.field("arguments")?.children().find((c) => c.isNamed());
    if (callee.kind() === "member_expression") {
      const method = callee.field("property")?.text();
      if (method === "push" || method === "replace" || method === "prefetch") {
        const module = routerModule(callee.field("object")!);
        if (module) add(first, method, module);
        continue;
      }
      if ((method === "redirect" || method === "rewrite") && isNextApi(callee.field("object"), "next/server", "NextResponse")) {
        add(first, method === "redirect" ? "responseRedirect" : "responseRewrite", "next/server");
        continue;
      }
    }
    const found = nextImportOf(callee);
    if (found?.module === "next/navigation" && (found.imported === "redirect" || found.imported === "permanentRedirect")) {
      add(first, found.imported, "next/navigation");
    }
  }
  return out;
}

// ---------------------------------------------------------- boundary ---

export interface Middleware {
  /** The root node of middleware.ts. */
  node: SgNode;
  file: string;
  kind: BoundaryKind;
  /** The exported handler function. */
  functionNode: SgNode | null;
  /** `config.matcher` when it is a literal: one path or a list. */
  matcher: string[] | null;
  /** The `config` export's object, or null. */
  configNode: SgNode | null;
}

/** The request boundary (middleware.ts) of `node`'s app, or null. */
export function middlewareOf(node: SgNode | string, options: NextOptions = {}): Middleware | null {
  const file = typeof node === "string" ? node : fileOf(node);
  const app = appOf(file, options);
  const found = boundaryFile(app);
  if (!found) return null;
  const root = parseFile(found.file).root();
  const exports = findExports(root);
  const fn = exports.find((e) => e.name === found.kind || e.name === "default")?.functionNode ?? null;
  const config = exports.find((e) => e.name === "config")?.valueNode ?? null;
  const matcherNode = config?.kind() === "object"
    ? config.children().find((c) => c.kind() === "pair" && c.field("key")?.text() === "matcher")?.field("value")
    : null;
  const matcherValue = literalValue(matcherNode);
  const matcher = typeof matcherValue === "string" ? [matcherValue]
    : Array.isArray(matcherValue) && matcherValue.every((m) => typeof m === "string") ? matcherValue as string[] : null;
  return { node: root, file: found.file, kind: found.kind, functionNode: fn, matcher, configNode: config };
}
