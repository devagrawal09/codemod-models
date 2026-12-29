import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { isImportType } from "@codemod-models/ecmascript-2025";
import type { UnknownFact } from "./facts.ts";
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
  languageOfPath,
  nextImportOf,
  numberValue,
  parseFile,
  propertyName,
  stringValue,
  unknownBinding,
} from "./syntax.ts";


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
  return routeForHref(routes.filter((r) => r.slot === null && !r.segments.some((s) => s.kind === "intercept")), href);
}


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
  const moduleFunctions = new Set<number>();
  const root = node.getRoot().root();
  const within = (n: SgNode) => n.range().start.index >= node.range().start.index && n.range().end.index <= node.range().end.index;
  if (isServerActionModule(root)) {
    for (const exp of findExports(root)) {
      if (exp.functionNode && within(exp.functionNode)) {
        moduleFunctions.add(exp.functionNode.id());
        out.push({ node: exp.functionNode, name: exp.name, nameNode: exp.nameNode, declared: "module" });
      }
    }
  }
  for (const fn of node.findAll({ rule: { any: [{ kind: "function_declaration" }, { kind: "arrow_function" }, { kind: "function_expression" }] } })) {
    if (moduleFunctions.has(fn.id()) || !hasDirective(fn, "use server")) continue;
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


export type HttpMethod = "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS";
const METHODS: readonly HttpMethod[] = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const nextServer = (source: SgNode | null) => ["next/server", "next/server.js"].includes(stringValue(source) ?? "");
const typeScriptSource = (node: SgNode) => {
  const language = languageOfPath(fileOf(node));
  return language === "typescript" || language === "tsx";
};

/** Whether a `next/server` module specifier is an erased TypeScript `import(...)` type. */
export function isServerImportType(source: SgNode): boolean {
  if (!nextServer(source) || !typeScriptSource(source)) return false;
  const args = source.parent();
  const call = args?.parent();
  return args?.kind() === "arguments" && !!call && isImportType(call);
}

/**
 * Sites that can read next/server's connection, with a narrow proof of direct
 * request-handler use. Pages can ask Next to stop prerendering; cached work,
 * module loading and after callbacks do not have that same contract. Never
 * infer the caller of an escaped binding or an unclassified loader.
 */
export function connectionUses(root: SgNode, options: NextOptions = {}): { node: SgNode; handler: boolean }[] {
  const result: { node: SgNode; handler: boolean }[] = [];
  const typeOnly = (node: SgNode) => node.children().some(child => child.kind() === "type");
  const unknown = (node: SgNode) => result.push({ node, handler: false });
  const allowErasedImport = typeScriptSource(root);
  let handlers: RouteHandler[] | undefined;
  const cached = (node: SgNode) => directivesOf(node).some(({ value }) => /^use cache(?:$|:)/.test(value));
  for (const statement of root.children()) {
    if (!["import_statement", "export_statement"].includes(String(statement.kind())) ||
        !nextServer(statement.field("source")) || typeOnly(statement)) continue;
    if (statement.kind() === "export_statement") {
      if (statement.children().some(child => child.kind() === "*" || child.kind() === "namespace_export") ||
          statement.findAll({ rule: { kind: "export_specifier" } }).some(spec => !typeOnly(spec) && spec.field("name")?.text() === "connection")) unknown(statement);
      continue;
    }
    const namespace = statement.find({ rule: { kind: "namespace_import" } });
    if (namespace && /\bconnection\b/.test(root.text())) unknown(namespace);
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      if (typeOnly(spec) || spec.field("name")?.text() !== "connection") continue;
      const binding = spec.field("alias") ?? spec.field("name")!;
      const uses = root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier" }] } })
        .filter(node => node.text() === binding.text() && !node.equals(binding));
      if (!uses.length) unknown(binding);
      for (const node of uses) {
        const call = node.parent();
        const fn = enclosingFunction(node);
        if (!fn || call?.kind() !== "call_expression" || !call.field("function")?.equals(node) ||
            call.parent()?.kind() !== "await_expression" || cached(fn) || cached(root) ||
            findExports(root).some(entry => entry.name === "dynamic")) {
          unknown(node);
          continue;
        }
        handlers ??= findRouteHandlers(root, options);
        result.push({ node, handler: handlers.some(handler => handler.router === "app" && handler.node?.equals(fn)) });
      }
    }
  }
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const name = call.field("function")?.text();
    if (name !== "require" && name !== "import") continue;
    const value = call.field("arguments")?.children().find(node => node.kind() === "string");
    if (value && nextServer(value) && /\bconnection\b/.test(root.text()) && !(allowErasedImport && isImportType(call))) unknown(call);
  }
  return result;
}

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

/** A literal or a statically readable string concatenation; undefined for anything else. */
export function literalValue(node: SgNode | null | undefined): unknown {
  if (!node) return undefined;
  const s = stringValue(node);
  if (s !== null) return s;
  switch (node.kind()) {
    case "number":
      return numberValue(node);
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
    case "binary_expression": {
      if (node.field("operator")?.text() !== "+") return undefined;
      const left = literalValue(node.field("left"));
      const right = literalValue(node.field("right"));
      const primitive = (v: unknown): v is string | number | boolean | null =>
        v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean";
      if (!primitive(left) || !primitive(right)) return undefined;
      return typeof left === "string" || typeof right === "string" ? String(left) + String(right) : Number(left) + Number(right);
    }
    case "array": {
      const items: unknown[] = [];
      let expectsItem = true;
      for (const child of node.children().filter(c => c.kind() !== "comment")) {
        if (child.kind() === ",") {
          if (expectsItem) return undefined;
          expectsItem = true;
        } else if (child.isNamed()) {
          items.push(literalValue(child));
          expectsItem = false;
        }
      }
      return items.some((v) => v === undefined) ? undefined : items;
    }
    case "object": {
      const out: Record<string, unknown> = {};
      for (const pair of node.children().filter((c) => c.isNamed() && c.kind() !== "comment")) {
        if (pair.kind() !== "pair") return undefined;
        const key = pair.field("key")!;
        const value = literalValue(pair.field("value"));
        if (value === undefined) return undefined;
        const name = propertyName(key);
        if (name === null) return undefined;
        out[name] = value;
      }
      return out;
    }
    case "as_expression":
    case "satisfies_expression":
    case "parenthesized_expression":
      return literalValue(node.children().find(c => c.isNamed() && c.kind() !== "comment"));
    case "type_assertion":
      return literalValue(node.children().findLast(c => c.isNamed() && c.kind() !== "comment"));
  }
  return undefined;
}


export type RequestApi = "cookies" | "headers" | "draftMode" | "params" | "searchParams" | "connection";

export interface RequestApiUse {
  /** The call (`cookies()`), or the read of the prop (`params` in `params.slug`, `{ params }`). */
  node: SgNode;
  api: RequestApi;
  /**
   * `"awaited"`: awaited, given to `use()`, `.then()` or an awaited
   * `Promise.all`. `"read"`: read without awaiting (`params.id`,
   * `const { id } = params`, `cookies().get()`), which Next.js 16 no longer
   * supports. `"passed"`: handed on as it is (an argument, a return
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
  if (parent.kind() === "arguments" && /(^|\.)use$/.test(parent.parent()?.field("function")?.text() ?? "")) return "awaited";
  if (parent.kind() === "variable_declarator" && parent.field("value")?.id() === current.id()) {
    return isCall || parent.field("name")?.kind() !== "identifier" ? "read" : "passed";
  }
  if (parent.kind() === "spread_element") return "read";
  return "passed";
}

/** The functions Next.js gives `params` and `searchParams` to in a route file. */
function propsTakers(node: SgNode, options: NextOptions): { fn: SgNode; arg: 0 | 1 }[] {
  const route = routeOf(node, options);
  if (!route || route.router !== "app") return [];
  const out: { fn: SgNode; arg: 0 | 1 }[] = [];
  for (const e of findExports(node)) {
    if (!e.functionNode) continue;
    if (e.name === "default" && ["page", "layout", "template", "default", "not-found"].includes(route.kind)) out.push({ fn: e.functionNode, arg: 0 });
    if (["generateMetadata", "generateViewport", "generateStaticParams"].includes(e.name) && e.name !== "generateStaticParams") out.push({ fn: e.functionNode, arg: 0 });
    if (route.kind === "route" && (METHODS as readonly string[]).includes(e.name)) out.push({ fn: e.functionNode, arg: 1 });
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
    if (!found || found.kind === "unknown") continue;
    const api = found.module === "next/headers" && ["cookies", "headers", "draftMode"].includes(found.imported)
      ? found.imported
      : found.module === "next/server" && found.imported === "connection" ? "connection" : null;
    if (api) out.push({ node: call, api: api as RequestApi, access: accessOf(call, true), functionNode: enclosingFunction(call) });
  }
  const within = (n: SgNode) => n.range().start.index >= node.range().start.index && n.range().end.index <= node.range().end.index;
  for (const { fn, arg } of propsTakers(node, options)) {
    const param = fn.field("parameters")?.children().filter((c) => c.isNamed() && c.kind() !== "comment")[arg]
      ?? (arg === 0 ? fn.field("parameter") : null);
    if (!param) continue;
    const pattern = param.kind() === "required_parameter" || param.kind() === "optional_parameter" ? param.field("pattern") : param;
    if (!pattern) continue;
    if (pattern.kind() === "object_pattern") {
      for (const prop of pattern.children()) {
        const key = prop.kind() === "shorthand_property_identifier_pattern" ? prop : prop.kind() === "pair_pattern" ? prop.field("key") : null;
        const local = prop.kind() === "pair_pattern" ? prop.field("value") : prop;
        if (!key || !local || !["params", "searchParams"].includes(key.text())) continue;
        for (const use of readsOf(fn, local.text())) {
          if (within(use)) out.push({ node: use, api: key.text() as RequestApi, access: accessOf(use, false), functionNode: fn });
        }
      }
    } else if (pattern.kind() === "identifier") {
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


export type NavigationKind =
  | "link"
  | "push"
  | "replace"
  | "prefetch"
  | "redirect"
  | "permanentRedirect"
  | "responseRedirect"
  | "responseRewrite";

export interface Navigation {
  /** The string literal holding the path. */
  node: SgNode;
  href: string;
  kind: NavigationKind;
  /** `next/router` or `next/navigation` for a router call, the module of the API otherwise. */
  module: string;
}

/** The Next module behind a router receiver, null for a non-router, or unknown. */
export function routerModule(object: SgNode): string | UnknownFact | null {
  if (object.kind() === "call_expression") {
    const found = nextImportOf(object.field("function")!);
    if (found?.kind === "unknown") return found;
    return found?.imported === "useRouter" && ["next/router", "next/navigation"].includes(found.module) ? found.module : null;
  }
  if (object.kind() !== "identifier") return null;
  let declarator: SgNode | null | undefined;
  try {
    const def = symbols(languageOf(object)).definition.get(object)?.[0]?.node;
    if (!def || def.kind() === "import_statement" || def.ancestors().some(a => a.kind() === "import_statement")) return unknownBinding(object);
    declarator = def?.kind() === "variable_declarator" ? def : def?.parent();
  } catch {
    return unknownBinding(object);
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
export function findNavigations(node: SgNode, options: { flagged?: UnknownFact[] } = {}): Navigation[] {
  const out: Navigation[] = [];
  const add = (value: SgNode | null | undefined, kind: NavigationKind, module: string) => {
    const str = hrefString(value);
    const href = stringValue(str);
    if (str && href !== null) out.push({ node: str, href, kind, module });
  };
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
        if (typeof module === "string") add(first, method, module);
        else if (module && hrefString(first)) options.flagged?.push(module);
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


/** Evaluate only strings: no coercion, property reads, imports or arbitrary calls. */
function staticRedirectString(node: SgNode | null | undefined, depth = 0): string | null {
  if (!node || depth >= 16) return null;
  const read = (value: SgNode | null | undefined) => staticRedirectString(value, depth + 1);
  const kind = node.kind();
  if (kind === "parenthesized_expression")
    return read(node.children().find(child => child.isNamed() && child.kind() !== "comment"));
  const literal = stringValue(node);
  if (literal !== null) return literal;
  if (kind === "template_string") {
    const raw = node.text().slice(1, -1);
    let result = "";
    let cursor = 0;
    for (const hole of node.children()) {
      if (hole.kind() !== "template_substitution") continue;
      const start = raw.indexOf(hole.text(), cursor);
      const value = read(hole.children().find(child => child.isNamed() && child.kind() !== "comment"));
      if (start < 0 || value === null) return null;
      const chunk = raw.slice(cursor, start);
      // Only use raw chunks when the raw and cooked text agree.
      if (/[\\\r]/.test(chunk)) return null;
      result += chunk + value;
      cursor = start + hole.text().length;
    }
    const tail = raw.slice(cursor);
    return /[\\\r]/.test(tail) ? null : result + tail;
  }
  if (kind === "binary_expression" && node.field("operator")?.text() === "+") {
    const left = read(node.field("left"));
    const right = read(node.field("right"));
    return left !== null && right !== null ? left + right : null;
  }
  if (kind !== "identifier") return null;
  const definitions = symbols(languageOf(node)).definition.get(node);
  if (definitions?.length !== 1) return null;
  const def = definitions[0]!.node;
  const declarator = def.kind() === "variable_declarator" ? def : def.parent();
  if (declarator?.kind() !== "variable_declarator" || fileOf(declarator) !== fileOf(node)
    || declarator.field("name")?.kind() !== "identifier"
    || declarator.parent()?.child(0)?.kind() !== "const"
    || declarator.range().end.index > node.range().start.index) return null;
  return read(declarator.field("value"));
}

/** Direct Next navigation redirects whose destination is a provable static string. */
export function findStaticRedirectTargets(root: SgNode): { node: SgNode; target: string }[] {
  const out: { node: SgNode; target: string }[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee) continue;
    const imported = nextImportOf(callee);
    if (imported?.module?.replace(/\.js$/, "") !== "next/navigation"
      || (imported.imported !== "redirect" && imported.imported !== "permanentRedirect")) continue;
    const first = call.field("arguments")?.children().find(child => child.isNamed() && child.kind() !== "comment");
    const target = staticRedirectString(first);
    if (target !== null) out.push({ node: call, target });
  }
  return out;
}

export interface Middleware {
  /** The root node of proxy.ts or middleware.ts. */
  node: SgNode;
  file: string;
  /** `proxy`, or `middleware` (still run, deprecated). */
  kind: BoundaryKind;
  /** The exported handler function. */
  functionNode: SgNode | null;
  /** `config.matcher` when it is a literal: one path or a list. */
  matcher: string[] | null;
  /** The `config` export's object, or null. */
  configNode: SgNode | null;
}

/** The request boundary of `node`'s app: proxy.ts, else the deprecated middleware.ts; null with neither. */
export function middlewareOf(node: SgNode | string, options: NextOptions = {}): Middleware | null {
  const file = typeof node === "string" ? node : fileOf(node);
  const app = appOf(file, options);
  const found = boundaryFile(app);
  if (!found) return null;
  const root = parseFile(found.file).root();
  const exports = findExports(root);
  const fn = exports.find((e) => e.name === found.kind || e.name === "default" || (e.name === "middleware"))?.functionNode ?? null;
  const config = exports.find((e) => e.name === "config")?.valueNode ?? null;
  const matcherNode = config?.kind() === "object"
    ? config.children().find((c) => c.kind() === "pair" && propertyName(c.field("key")) === "matcher")?.field("value")
    : null;
  const matcherValue = literalValue(matcherNode);
  const matcher = typeof matcherValue === "string" ? [matcherValue]
    : Array.isArray(matcherValue) && matcherValue.every((m) => typeof m === "string") ? matcherValue as string[] : null;
  return { node: root, file: found.file, kind: found.kind, functionNode: fn, matcher, configNode: config };
}
