// The routes of an app, from every place React Router 5 reads them: <Route>,
// <Redirect> and the <Switch> that picks the first of its children to match.

import { type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { apiOf, mentionsRouterModule } from "./apis.ts";
import { attributeValue, fileOf, jsxAttribute, openingTag, rootOf, SOURCE_GLOB, stringValue, unwrap, where } from "./ast.ts";
import { patternParams } from "./paths.ts";
import { detectVersion, type Version } from "./version.ts";

/** How a `<Route>` renders when it matches. */
export type RenderKind = "component" | "render" | "children" | "children-function" | "none";

/** One `<Route>`. */
export interface Route {
  kind: "route";
  /** The `<Route>` element. */
  node: SgNode;
  /** `<file>:<line>:<column>` of the element. */
  id: string;
  file: string;
  /** The path as written; null without a `path` prop (it matches every URL) or when it isn't a string literal. */
  path: string | null;
  /** `path={["/a", "/b"]}`: each pattern; null for anything else. */
  paths: string[] | null;
  /** The `path` prop's value expression. */
  pathNode: SgNode | null;
  /** A `path` prop that isn't a string literal or an array of them (`${match.path}/edit`). */
  dynamicPath: boolean;
  /** `exact`, `strict`, `sensitive`: true or false, or null when the prop's value isn't a boolean literal. */
  exact: boolean | null;
  strict: boolean | null;
  sensitive: boolean | null;
  /** Params of `path`: `["id"]`. */
  params: string[];
  render: RenderKind;
  /** `component={X}`'s expression. */
  componentNode: SgNode | null;
  /** `render={...}`'s or `children={...}`'s function. */
  renderNode: SgNode | null;
  /** The JSX children, whitespace text and comment-only expressions left out. */
  childNodes: SgNode[];
  /** Props besides `path`, `exact`, `strict`, `sensitive`, `component`, `render`, `children` and `key`: `location` and anything a wrapper adds. */
  otherProps: string[];
  /** `{...props}` on the element. */
  spread: boolean;
  keyNode: SgNode | null;
  /** The `<Switch>` it is a direct child of, by id. */
  switchId: string | null;
  /** The `<Route>` whose JSX it is inside, by id. */
  parentId: string | null;
}

/** One `<Redirect>`. */
export interface Redirect {
  kind: "redirect";
  node: SgNode;
  id: string;
  file: string;
  /** `from` as written (only meaningful inside a `<Switch>`), null without one or when it isn't a string literal. */
  from: string | null;
  fromNode: SgNode | null;
  /** `to` as a string literal; null for an object or expression. */
  to: string | null;
  toNode: SgNode | null;
  push: boolean | null;
  exact: boolean | null;
  strict: boolean | null;
  /** Props besides `to`, `from`, `push`, `exact`, `strict` and `key`. */
  otherProps: string[];
  spread: boolean;
  keyNode: SgNode | null;
  switchId: string | null;
  parentId: string | null;
}

/** One `<Switch>`: it renders the first child whose `path` (or `from`) matches. */
export interface Switch {
  node: SgNode;
  id: string;
  file: string;
  /** Its `<Route>` and `<Redirect>` children, in order. */
  entries: (Route | Redirect)[];
  /** Other children: elements that aren't React Router's routes, expressions, text. Comment-only expressions are left out. */
  others: SgNode[];
  /** Comment-only `{/* ... *\/}` children. */
  comments: SgNode[];
  /** Its props (`location`). */
  props: string[];
  /** The `<Route>` whose JSX it is inside. */
  parentId: string | null;
}

/** A declaration the model saw and could not read. */
export interface Skipped {
  node: SgNode;
  reason: string;
}

/** One app: a package that uses React Router 5. */
export interface App {
  dir: string;
  version: Version;
  routes: Route[];
  redirects: Redirect[];
  switches: Switch[];
  skipped: Skipped[];
}

/** What one file declares. */
export interface FileRoutes {
  routes: Route[];
  redirects: Redirect[];
  switches: Switch[];
  skipped: Skipped[];
}

const apps = new Map<string, App>();

/** The app `file` belongs to, read once per step and worker. */
export function appOf(file: string, checkVersion = true): App {
  const version = detectVersion(file, checkVersion);
  let app = apps.get(version.dir);
  if (!app) {
    const prefix = version.dir === "." ? "" : `${version.dir}/`;
    app = { dir: version.dir, version, routes: [], redirects: [], switches: [], skipped: [] };
    for (const path of files.list(`${prefix}${SOURCE_GLOB}`)) {
      if (path.includes("node_modules/") || /\.d\.[mc]?ts$/.test(path)) continue;
      if (!mentionsRouterModule(files.read(path))) continue;
      const read = readFile(rootOf(path));
      app.routes.push(...read.routes);
      app.redirects.push(...read.redirects);
      app.switches.push(...read.switches);
      app.skipped.push(...read.skipped);
    }
    apps.set(version.dir, app);
  }
  return app;
}

/** The routes, redirects and switches `root`'s file declares. Reads the node's own tree, so edits made from them apply to it. */
export function readFile(root: SgNode): FileRoutes {
  const file = fileOf(root);
  const top = root.getRoot().root();
  const out: FileRoutes = { routes: [], redirects: [], switches: [], skipped: [] };
  const elements = top.findAll({ rule: { any: [{ kind: "jsx_element" }, { kind: "jsx_self_closing_element" }] } });
  const named = new Map<string, string>();
  for (const element of elements) {
    const api = apiOf(openingTag(element)?.field("name") ?? null);
    if (api && (api.name === "Route" || api.name === "Redirect" || api.name === "Switch")) named.set(element.key(), api.name);
  }
  const parentRoute = (element: SgNode): string | null => {
    for (const a of element.ancestors()) if (named.get(a.key()) === "Route") return idOf(a);
    return null;
  };
  const switchOf = (element: SgNode): string | null => {
    const parent = element.parent();
    return parent && named.get(parent.key()) === "Switch" ? idOf(parent) : null;
  };
  for (const element of elements) {
    const name = named.get(element.key());
    if (name === "Route") out.routes.push(readRoute(element, file, switchOf(element), parentRoute(element), out.skipped));
    else if (name === "Redirect") out.redirects.push(readRedirect(element, file, switchOf(element), parentRoute(element)));
  }
  for (const element of elements) {
    if (named.get(element.key()) !== "Switch") continue;
    const id = idOf(element);
    const entries: (Route | Redirect)[] = [];
    const others: SgNode[] = [];
    const comments: SgNode[] = [];
    for (const child of childrenOf(element)) {
      if (isCommentOnly(child)) {
        comments.push(child);
        continue;
      }
      const entry = out.routes.find((r) => r.node.key() === child.key()) ?? out.redirects.find((r) => r.node.key() === child.key());
      if (entry) entries.push(entry);
      else others.push(child);
    }
    out.switches.push({ node: element, id, file, entries, others, comments, props: propNames(element), parentId: parentRoute(element) });
  }
  return out;
}

function idOf(element: SgNode): string {
  const at = element.range().start;
  return `${fileOf(element)}:${at.line + 1}:${at.column + 1}`;
}

/** A boolean prop: true when bare or `{true}`, false for `{false}` or absent, null for anything else. */
function booleanProp(element: SgNode, name: string): boolean | null {
  const attr = jsxAttribute(element, name);
  if (!attr) return false;
  const value = attr.children().filter((c) => c.isNamed())[1];
  if (!value) return true;
  const inner = attributeValue(attr);
  if (inner?.text() === "true") return true;
  if (inner?.text() === "false") return false;
  return null;
}

function propNames(element: SgNode): string[] {
  const tag = openingTag(element);
  if (!tag) return [];
  return tag.children().filter((c) => c.kind() === "jsx_attribute").map((a) => a.child(0)?.text() ?? "");
}

function hasSpread(element: SgNode): boolean {
  return !!openingTag(element)?.children().some((c) => c.kind() === "jsx_expression");
}

/** A JSX element's children that matter: elements, expressions and non-blank text. */
export function childrenOf(element: SgNode): SgNode[] {
  if (element.kind() !== "jsx_element") return [];
  const open = element.field("open_tag");
  const close = element.field("close_tag");
  return element.children().filter((c) => {
    if (!c.isNamed()) return false;
    if (open && c.key() === open.key()) return false;
    if (close && c.key() === close.key()) return false;
    if (c.kind() === "jsx_closing_element" || c.kind() === "jsx_opening_element") return false;
    if (c.kind() === "jsx_text") return c.text().trim().length > 0;
    return true;
  });
}

export function isCommentOnly(node: SgNode): boolean {
  if (node.kind() !== "jsx_expression") return false;
  const inner = node.children().filter((c) => c.isNamed());
  return inner.length > 0 && inner.every((c) => c.kind() === "comment");
}

const ROUTE_PROPS = new Set(["path", "exact", "strict", "sensitive", "component", "render", "children", "key"]);
const REDIRECT_PROPS = new Set(["to", "from", "push", "exact", "strict", "key"]);

function readRoute(element: SgNode, file: string, switchId: string | null, parentId: string | null, skipped: Skipped[]): Route {
  const pathNode = attributeValue(jsxAttribute(element, "path"));
  const literal = stringValue(pathNode);
  const arrayNode = unwrap(pathNode);
  const items = arrayNode?.kind() === "array" ? arrayNode.children().filter((c) => c.isNamed() && c.kind() !== "comment") : null;
  const paths = items && items.every((i) => stringValue(i) !== null) ? items.map((i) => stringValue(i)!) : null;
  const dynamicPath = !!pathNode && literal === null && paths === null;
  if (dynamicPath) skipped.push({ node: element, reason: `${where(element)}: path is not a string literal` });
  const componentNode = attributeValue(jsxAttribute(element, "component"));
  const renderNode = attributeValue(jsxAttribute(element, "render"));
  const childrenProp = attributeValue(jsxAttribute(element, "children"));
  const childNodes = childrenOf(element).filter((c) => !isCommentOnly(c));
  const fnChild =
    childNodes.length === 1 && childNodes[0].kind() === "jsx_expression" && /^(arrow_function|function_expression)$/.test(String(unwrap(childNodes[0].children().find((c) => c.isNamed()) ?? null)?.kind()));
  const render: RenderKind = componentNode
    ? "component"
    : renderNode
      ? "render"
      : fnChild || (childrenProp && /^(arrow_function|function_expression)$/.test(String(unwrap(childrenProp)?.kind())))
        ? "children-function"
        : childNodes.length || childrenProp
          ? "children"
          : "none";
  return {
    kind: "route",
    node: element,
    id: idOf(element),
    file,
    path: literal,
    paths,
    pathNode,
    dynamicPath,
    exact: booleanProp(element, "exact"),
    strict: booleanProp(element, "strict"),
    sensitive: booleanProp(element, "sensitive"),
    params: literal ? patternParams(literal) : [...new Set((paths ?? []).flatMap(patternParams))],
    render,
    componentNode,
    renderNode: renderNode ?? (render === "children-function" ? (childrenProp ?? unwrap(childNodes[0].children().find((c) => c.isNamed()) ?? null)) : null),
    childNodes,
    otherProps: propNames(element).filter((p) => !ROUTE_PROPS.has(p)),
    spread: hasSpread(element),
    keyNode: jsxAttribute(element, "key"),
    switchId,
    parentId,
  };
}

function readRedirect(element: SgNode, file: string, switchId: string | null, parentId: string | null): Redirect {
  const fromNode = attributeValue(jsxAttribute(element, "from"));
  const toNode = attributeValue(jsxAttribute(element, "to"));
  return {
    kind: "redirect",
    node: element,
    id: idOf(element),
    file,
    from: stringValue(fromNode),
    fromNode,
    to: stringValue(toNode),
    toNode,
    push: booleanProp(element, "push"),
    exact: booleanProp(element, "exact"),
    strict: booleanProp(element, "strict"),
    otherProps: propNames(element).filter((p) => !REDIRECT_PROPS.has(p)),
    spread: hasSpread(element),
    keyNode: jsxAttribute(element, "key"),
    switchId,
    parentId,
  };
}

/** The route `node` is in: the innermost `<Route>` whose element holds it. */
export function routeAt(app: App, node: SgNode): Route | null {
  const file = fileOf(node);
  const at = node.range();
  let best: Route | null = null;
  for (const route of app.routes) {
    if (route.file !== file) continue;
    const r = route.node.range();
    if (at.start.index >= r.start.index && at.end.index <= r.end.index) {
      if (!best || r.end.index - r.start.index < best.node.range().end.index - best.node.range().start.index) best = route;
    }
  }
  return best;
}
