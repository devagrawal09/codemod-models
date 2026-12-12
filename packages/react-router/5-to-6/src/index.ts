// @codemod-models/react-router-5-to-6: helpers that rewrite React Router 5
// code into React Router 6 code. Each reads with the React Router 5 model and
// writes with the React Router 6 one, which is created with
// { checkVersion: false } because the app's package.json still declares 5
// until the migration bumps it.

import type { Edit, SgNode } from "codemod/ast-grep";
import { reactRouter as reactRouter5, isSimplePath, patternsOverlap, type HistoryBinding, type HistoryUse, type Redirect, type Route, type Switch } from "@codemod-models/react-router-5";
import { reactRouter as reactRouter6 } from "@codemod-models/react-router-6";

/** The marker of a comment this migration leaves where it stopped. A file that has one is left alone on later runs. */
export const TODO = "TODO(react-router-5-to-6): ";

/** Why a file was left for you, one sentence each. */
export const REASONS = {
  importClash: "Resolve overlapping router imports.",
  opaque: "Review namespace imports, re-exports or CommonJS router bindings manually.",
  switchShape: "Check Switch attributes, selected location, or empty route tree manually.",
  nestedSwitch: "Review nested routes, relative matching, and outlet placement.",
  switchRoutes: "Review nested routes, Switch order/overlap, non-exact or dynamic paths, and component/render/children props.",
  redirect: "Review Redirect from/state/target or conditional matching manually.",
  navLink: "Review v5 NavLink active styling or matching props manually.",
  link: "Review Link or NavLink destinations: move state out of to and check relative matching.",
  changedApi: "Review StaticRouter, matchPath, or low-level Router's changed v6 API.",
  historyBinding: "Review useHistory aliases, non-const bindings, or explicit history types.",
  historyScope: "Review useHistory outside a local function block.",
  historyUse: "Review history state/location/listeners, relative destinations, or escaping/shadowed history bindings.",
  leftover: "Review remaining v5 API usage, routes outside Switch, or shadowed router bindings.",
  overlap: "Review overlapping route and navigation edits.",
} as const;

/** The v5 exports this migration rewrites or must see gone. */
const LEGACY = new Set(["Switch", "Route", "Redirect", "useHistory", "withRouter", "useRouteMatch", "Prompt", "RouteComponentProps", "RedirectProps", "SwitchProps"]);
/** What each v5 export is called in v6. */
export const RENAMES: Readonly<Record<string, string>> = { Switch: "Routes", Redirect: "Navigate", useHistory: "useNavigate" };
const MIGRATED = new Set(["Switch", "Route", "Redirect", "useHistory"]);
const CHANGED = new Set(["StaticRouter", "matchPath", "Router"]);
const JSX_TAGS = { rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }] } };

/**
 * A route's v6 path: the v5 path when `exact`, `/*` appended when it matched
 * as a prefix, `*` for a route without a path or a non-exact `/`. Null when
 * the path isn't a plain absolute one (params allowed, no optional params,
 * wildcards or regexps), or `exact` isn't a literal.
 */
export function v6PathOf(route: Route): string | null {
  if (route.exact === null || route.strict !== false || route.sensitive !== false) return null;
  if (!route.pathNode) return route.exact ? null : "*";
  if (route.path === null || !isSimplePath(route.path)) return null;
  if (route.path === "/" && !route.exact) return "*";
  return route.exact ? route.path : `${route.path}/*`;
}

/** The text of a JSX attribute holding `value`, or null. */
function attributeText(value: SgNode | null): string | null {
  const attr = value?.ancestors().find((a) => a.kind() === "jsx_attribute");
  return attr?.text() ?? null;
}

function tagName(element: SgNode): SgNode {
  return (element.kind() === "jsx_element" ? element.field("open_tag")! : element).field("name")!;
}

/** The per-file state of one migration: names, fresh names, edits, the first reason to stop. */
class FileMigration {
  readonly m5 = reactRouter5();
  readonly m6 = reactRouter6({ checkVersion: false });
  readonly edits: Edit[] = [];
  readonly handled = new Set<string>();
  reason: string | null = null;
  private readonly occupied: Set<string>;
  private readonly locals = new Map<string, string>();
  private routeLocal: string | null = null;
  /** Import specifier rewrites, by specifier key, committed last so a specifier gets one edit. */
  private readonly specifiers = new Map<string, { node: SgNode; text: string }>();
  readonly root: SgNode;
  readonly bindings: Map<string, { name: string; specifier: SgNode; statement: SgNode }>;

  constructor(root: SgNode, bindings: Map<string, { name: string; specifier: SgNode; statement: SgNode }>) {
    this.root = root;
    this.bindings = bindings;
    this.occupied = new Set(
      root.findAll({ rule: { any: ["identifier", "type_identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern"].map((kind) => ({ kind })) } }).map((n) => n.text()),
    );
  }

  fail(reason: string) {
    this.reason ??= reason;
  }

  fresh(preferred: string): string {
    let id = preferred;
    for (let i = 1; this.occupied.has(id); i++) id = preferred + i;
    this.occupied.add(id);
    return id;
  }

  /** The local name a v5 binding has in v6: its alias, or a fresh v6 name. Plans the specifier rename. */
  renamed(local: string): string {
    const binding = this.bindings.get(local)!;
    const to = RENAMES[binding.name];
    if (!to) return local;
    const known = this.locals.get(local);
    if (known) return known;
    const next = local !== binding.name ? local : this.fresh(to);
    this.locals.set(local, next);
    this.planSpecifier(binding.specifier, next === to ? to : `${to} as ${next}`);
    return next;
  }

  /** The local name of v6's `Route` for an element route a `<Redirect>` becomes. */
  route(redirect: Redirect): string {
    const local = tagName(redirect.node).text();
    const binding = this.bindings.get(local);
    if (!binding) {
      this.fail(REASONS.leftover);
      return "Route";
    }
    const existing = [...this.bindings].find(([, b]) => b.name === "Route" && b.statement.equals(binding.statement));
    if (existing) return existing[0];
    if (this.routeLocal) return this.routeLocal;
    const name = this.fresh("Route");
    this.routeLocal = name;
    const planned = this.specifiers.get(binding.specifier.key())?.text ?? binding.specifier.text();
    this.planSpecifier(binding.specifier, `${planned}, ${name === "Route" ? "Route" : `Route as ${name}`}`);
    return name;
  }

  planSpecifier(node: SgNode, text: string) {
    const known = this.specifiers.get(node.key());
    // A rename planned after the Route was appended keeps the Route.
    const suffix = known && known.text.includes(", Route") && !text.includes(", Route") ? known.text.slice(known.text.indexOf(", Route")) : "";
    this.specifiers.set(node.key(), { node, text: text + suffix });
  }

  /** Every edit, the import specifier rewrites included. */
  allEdits(): Edit[] {
    return [...this.edits, ...[...this.specifiers.values()].map((s) => s.node.replace(s.text))];
  }

  markTag(element: SgNode) {
    this.handled.add(tagName(element).key());
    if (element.kind() === "jsx_element") this.handled.add(element.field("close_tag")!.field("name")!.key());
  }

  renameTag(element: SgNode, to: string) {
    this.markTag(element);
    this.edits.push(tagName(element).replace(to));
    if (element.kind() === "jsx_element") this.edits.push(element.field("close_tag")!.field("name")!.replace(to));
  }
}

/**
 * A `<Route>` inside a `<Switch>` as a v6 element route:
 * `<Route path="/about" element={<About />} />`. The element is the route's
 * one JSX child, or `component={X}` rendered as `<X />` when X is a function
 * in the file that declares no parameters (so it can't read the route
 * props). Null when the route can't move as it is; `last` says whether it
 * is the `<Switch>`'s last child, where a catch-all may go.
 */
export function v6RouteOf(m: FileMigration, route: Route, last: boolean): { path: string; text: string } | null {
  if (route.otherProps.length || route.spread) return null;
  const path = v6PathOf(route);
  if (!path || (path === "*" && !last)) return null;
  let element: string;
  if (route.render === "component" && route.node.kind() === "jsx_self_closing_element") {
    const component = m.m5.componentOf(route);
    if (!component || component.source !== "local" || component.shape !== "function" || component.takesRouteProps !== false) return null;
    if (!/^[A-Z_$][\w$]*$/.test(component.name) || route.componentNode!.ancestors().find((a) => a.kind() === "jsx_attribute")!.find({ rule: { kind: "comment" } })) return null;
    element = `<${component.name} />`;
  } else if (route.render === "children" && route.childNodes.length === 1 && /^jsx_(element|self_closing_element)$/.test(String(route.childNodes[0].kind()))) {
    const child = route.childNodes[0];
    const routerElement = child.findAll({ rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }] } }).some((e) => m.m5.apiOf(e.field("name")));
    if (routerElement) return null;
    element = child.text();
  } else return null;
  const pathText = route.pathNode && path === route.path ? attributeText(route.pathNode) : `path=${JSON.stringify(path)}`;
  const key = route.keyNode ? ` ${route.keyNode.text()}` : "";
  return { path, text: `<${tagName(route.node).text()} ${pathText}${key} element={${element}} />` };
}

/**
 * A `<Redirect>` as `<Navigate to replace />` (no `replace` when v5 had
 * `push`), or inside a `<Switch>` as an element route around it: an exact
 * static `from`, or `*` for the last child. Null when the redirect can't
 * move as it is: a `to` that isn't an absolute string, state, a `from`
 * outside a `<Switch>`, a dynamic `from`.
 */
export function v6NavigateOf(m: FileMigration, redirect: Redirect, inSwitch: boolean, last: boolean): { path: string; text: string } | null {
  if (redirect.node.kind() !== "jsx_self_closing_element" || redirect.otherProps.length || redirect.spread || redirect.strict !== false) return null;
  if (redirect.to === null || !/^\/(?!\/)\S*$/.test(redirect.to)) return null;
  if (redirect.push === null || (!redirect.fromNode && redirect.exact) || (!inSwitch && (redirect.fromNode || redirect.keyNode))) return null;
  const path = redirect.fromNode ? redirect.from : "*";
  if (redirect.fromNode) {
    if (path === null || !isSimplePath(path) || path.includes(":") || redirect.exact !== true) return null;
  } else if (inSwitch && !last) return null;
  const navigate = `<${m.renamed(tagName(redirect.node).text())} ${attributeText(redirect.toNode)}${redirect.push ? "" : " replace"} />`;
  if (!inSwitch) return { path: path!, text: navigate };
  const key = redirect.keyNode ? ` ${redirect.keyNode.text()}` : "";
  return { path: path!, text: `<${m.route(redirect)} path=${JSON.stringify(path)}${key} element={${navigate}} />` };
}

function overlapping(a: string, b: string): boolean {
  const v5 = (p: string) => (p === "*" ? { path: null, exact: false } : p.endsWith("/*") ? { path: p.slice(0, -2), exact: false } : { path: p, exact: true });
  return patternsOverlap(v5(a), v5(b)) !== false;
}

/** `<Switch>` to `<Routes>`, each child to an element route. Fails the file when any child can't move or two paths overlap. */
export function migrateSwitch(m: FileMigration, sw: Switch) {
  if (sw.props.length || sw.node.kind() !== "jsx_element" || (sw.entries.length === 0 && sw.others.length === 0)) return m.fail(REASONS.switchShape);
  if (sw.parentId) return m.fail(REASONS.nestedSwitch);
  if (sw.others.length) return m.fail(REASONS.switchRoutes);
  const seen: string[] = [];
  for (const [i, entry] of sw.entries.entries()) {
    const last = i === sw.entries.length - 1;
    const v6 = entry.kind === "route" ? v6RouteOf(m, entry, last) : v6NavigateOf(m, entry, true, last);
    if (!v6 || (v6.path !== "*" && seen.some((o) => overlapping(v6.path, o)))) return m.fail(REASONS.switchRoutes);
    seen.push(v6.path);
    m.markTag(entry.node);
    m.edits.push(entry.node.replace(v6.text));
  }
  m.renameTag(sw.node, m.renamed(tagName(sw.node).text()));
}

/** A history call as a `navigate` call: `push(url, state)`, `replace(url)`, `goBack()`, `goForward()`, `go(n)`. Null for anything else. */
export function navigateCallOf(use: HistoryUse, navigate: string): string | null {
  const args = use.args;
  const absolute = (n: SgNode | undefined) => !!n && n.kind() === "string" && /^\/(?!\/)\S*$/.test(n.text().slice(1, -1));
  if ((use.method === "push" || use.method === "replace") && (args.length === 1 || args.length === 2) && absolute(args[0]) && args[1]?.kind() !== "spread_element") {
    const options = [...(use.method === "replace" ? ["replace: true"] : []), ...(args.length === 2 ? [`state: ${args[1].text()}`] : [])];
    return `${navigate}(${args[0].text()}${options.length ? `, { ${options.join(", ")} }` : ""})`;
  }
  if ((use.method === "goBack" || use.method === "goForward") && !args.length) return `${navigate}(${use.method === "goBack" ? "-1" : "1"})`;
  if (use.method === "go" && args.length === 1 && /^-?[1-9]\d*$/.test(args[0].text())) return `${navigate}(${args[0].text()})`;
  return null;
}

/**
 * `const history = useHistory()` to `const navigate = useNavigate()`, and
 * each call in an event handler to `navigate(...)`. Fails the file for
 * anything that reads history at render time, keeps it, or reads
 * `location`, `listen` or `block`.
 */
export function migrateHistory(m: FileMigration, binding: HistoryBinding) {
  if (binding.calleeNode.kind() !== "identifier" || !m.bindings.has(binding.calleeNode.text())) return m.fail(REASONS.leftover);
  if (!binding.nameNode || binding.declaration !== "const" || binding.typed || binding.callNode.field("arguments")!.children().some((c) => c.isNamed()))
    return m.fail(REASONS.historyBinding);
  if (!binding.scopeNode) return m.fail(REASONS.historyScope);
  m.handled.add(binding.calleeNode.key());
  m.edits.push(binding.calleeNode.replace(m.renamed(binding.calleeNode.text())));
  const navigate = m.fresh("navigate");
  for (const use of binding.uses) {
    const call = use.callNode;
    const replacement = use.inScope && use.inEventHandler && call && !use.optional && !call.find({ rule: { kind: "comment" } }) ? navigateCallOf(use, navigate) : null;
    if (!replacement) return m.fail(REASONS.historyUse);
    m.edits.push(call!.replace(replacement));
  }
  m.edits.push(binding.nameNode.replace(navigate));
}

/** What `migrateFile` did: the edits, or why it left the file with a TODO comment. */
export interface FileResult {
  changes: Edit[];
  /** The reason in a new or existing TODO comment; null when nothing was left. */
  left: string | null;
}

function todo(root: SgNode, reason: string): FileResult {
  const first = root.children().find((n) => n.isNamed() && n.kind() !== "hash_bang_line" && !(n.kind() === "expression_statement" && n.child(0)?.kind() === "string"));
  const comment = `// ${TODO}${reason}\n`;
  return { changes: [first ? first.replace(comment + first.text()) : root.replace(root.text() + comment)], left: reason };
}

/** Only migrate destinations whose meaning is the same on v5 and v6. */
function checkLinks(m: FileMigration) {
  for (const tag of m.root.findAll(JSX_TAGS)) {
    const api = m.m5.apiOf(tag.field("name"))?.name;
    if (api !== "Link" && api !== "NavLink") continue;
    if (tag.children().some((n) => n.kind() === "jsx_expression")) return m.fail(REASONS.link);
    const attrs = tag.children().filter((n) => n.kind() === "jsx_attribute");
    const of = (name: string) => attrs.filter((n) => n.child(0)?.text() === name);
    if (api === "NavLink" && ["activeClassName", "activeStyle", "exact", "strict", "sensitive", "isActive", "location"].some((name) => of(name).length))
      return m.fail(REASONS.navLink);
    const to = of("to");
    const value = to.length === 1 ? to[0].children().filter((n) => n.isNamed())[1] : null;
    const expr = value?.kind() === "jsx_expression" ? value.children().find((n) => n.isNamed() && n.kind() !== "comment") : value;
    if (expr?.kind() !== "string" || !/^\/(?!\/)[^\s\\]*$/.test(expr.text().slice(1, -1))) return m.fail(REASONS.link);
  }
}

/**
 * Migrates one file, or none of it: `<Switch>` to `<Routes>` with element
 * routes, `<Redirect>` to `<Navigate>`, `useHistory()` to `useNavigate()`.
 * When anything in the file can't move safely, it makes no partial edit and
 * adds one `// TODO(react-router-5-to-6): <reason>` comment at the top
 * instead (after directives), and later runs leave that file alone.
 */
export function migrateFile(root: SgNode, { multipleSwitchTrees }: { multipleSwitchTrees?: boolean } = {}): FileResult {
  const file = root.getRoot().root();
  const marker = `// ${TODO}`;
  for (const comment of file.findAll({ rule: { kind: "comment" } })) {
    if (comment.text().startsWith(marker)) return { changes: [], left: comment.text().slice(marker.length).trim() || REASONS.leftover };
  }
  const m5 = reactRouter5();
  const named = m5.findImports(file);
  if (m5.findOpaqueBindings(file).length) return todo(file, REASONS.opaque);
  if (named.some((i) => CHANGED.has(i.name))) return todo(file, REASONS.changedApi);
  const imports = named.filter((i) => LEGACY.has(i.name));
  const bindings = new Map<string, { name: string; specifier: SgNode; statement: SgNode }>();
  let clash = false;
  for (const i of imports) {
    if (bindings.has(i.local)) clash = true;
    bindings.set(i.local, { name: i.name, specifier: i.specifierNode, statement: i.statementNode });
  }
  const m = new FileMigration(file, bindings);
  if (clash) m.fail(REASONS.importClash);
  if (named.some((i) => i.name === "Link" || i.name === "NavLink")) checkLinks(m);
  if (m.reason) return todo(file, m.reason);

  if (bindings.size && imports.every((i) => i.name === "Route")) {
    // Read with the v6 model: a file that already renders v6's <Routes> is mid-migration or done.
    const importsRoutes = file
      .findAll(JSX_TAGS)
      .some((tag) => m.m6.apiOf(tag.field("name"))?.name === "Routes");
    const v5Props = m5.findRoutes(file).some((r) => r.render === "component" || r.render === "render" || !!r.node.find({ rule: { kind: "jsx_attribute", has: { kind: "property_identifier", regex: "^exact$" } } }));
    if (importsRoutes && !v5Props) return { changes: [], left: null };
  }
  if (!bindings.size) return { changes: [], left: null };

  const switches = m5.findSwitches(file);
  for (const sw of switches) migrateSwitch(m, sw);
  for (const redirect of m5.findRedirects(file)) {
    if (m.handled.has(tagName(redirect.node).key())) continue;
    const v6 = v6NavigateOf(m, redirect, false, false);
    if (!v6) {
      m.fail(REASONS.redirect);
      continue;
    }
    m.markTag(redirect.node);
    m.edits.push(redirect.node.replace(v6.text));
  }
  for (const binding of m5.findHistory(file)) migrateHistory(m, binding);
  for (const use of m5.findApiUses(file)) {
    if (!m.bindings.has(use.node.text()) || !LEGACY.has(use.api.name)) continue;
    if (!m.handled.has(use.node.key())) m.fail(REASONS.leftover);
  }
  for (const [local, binding] of bindings) {
    if (!MIGRATED.has(binding.name)) m.fail(REASONS.leftover);
    else m.renamed(local);
  }
  if (m.reason) return todo(file, m.reason);

  // A component can mount another Switch under its Route without any JSX
  // ancestry in the source, even across files. Single-file rewrites cannot
  // prove such trees are independent, so don't convert them to absolute Routes.
  if (switches.length && (switches.length > 1 || (multipleSwitchTrees ?? m5.switches(file).length > 1))) return todo(file, REASONS.nestedSwitch);

  const edits = m.allEdits();
  const ordered = [...edits].sort((a, b) => a.startPos - b.startPos);
  if (ordered.some((e, i) => i > 0 && e.startPos < ordered[i - 1].endPos)) return todo(file, REASONS.overlap);
  return { changes: edits, left: null };
}

export type { FileMigration };
