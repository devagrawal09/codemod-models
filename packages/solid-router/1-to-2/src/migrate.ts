import type { Edit, SgNode, SgRoot } from "codemod/ast-grep";
import { code, freshName, insertBefore, remove, replace, type Value } from "codemod/ast-edit";
import { solidRouter as router1, type Link, type Navigation, type Router } from "@codemod-models/solid-router-1";
import { MOVED_TO_WEB, RENAMED, ROUTER, UNMIGRATABLE } from "./modules.ts";
import { args, attributesOf, attributeValue, definitionOf, tagNameOf, unquote, usesOf, where } from "./syntax.ts";

export type Change = Edit;

/**
 * Reads go through the 1.x model, which checks each file's manifest still
 * declares the component API: the migration runs before the version bump.
 */
const read = () => router1();
const apiOf = (node: SgNode | null | undefined) => read().apiOf(node);

function fail(node: SgNode, why: string): never {
  throw new Error(`${where(node)}: ${why}`);
}

const NAME = /^[A-Za-z_][\w]*$/;

// ---- What can migrate -----------------------------------------------------------------

const ROUTE_ATTRIBUTES = new Set(["path", "component", "preload", "load", "matchFilters", "info"]);
const ROUTER_ATTRIBUTES: Record<string, Set<string>> = {
  Router: new Set(["root", "base", "rootPreload", "rootLoad", "singleFlight", "transformUrl", "url", "actionBase", "explicitLinks", "preload", "scrollRestoration"]),
  HashRouter: new Set(["root", "base", "rootPreload", "rootLoad", "singleFlight", "transformUrl", "actionBase", "explicitLinks", "preload"]),
  MemoryRouter: new Set(["root", "base", "rootPreload", "rootLoad", "singleFlight", "transformUrl", "actionBase", "explicitLinks", "preload"]),
  StaticRouter: new Set(["root", "base", "rootPreload", "rootLoad", "singleFlight", "transformUrl", "url"]),
};

function openTag(element: SgNode): SgNode | null {
  return element.is("jsx_element") ? element.field("open_tag") : element;
}

function hasSpread(element: SgNode): boolean {
  return (openTag(element)?.children() ?? []).some((c) => c.is("jsx_expression"));
}

/** The JSX children that matter: not whitespace-only text or comments. */
function contentOf(element: SgNode): SgNode[] {
  if (!element.is("jsx_element")) return [];
  return element
    .children()
    .slice(1, -1)
    .filter((c) => !(c.is("jsx_text") && !c.text().trim()) && !(c.is("jsx_expression") && !c.children().some((n) => n.isNamed() && !n.is("comment"))));
}

function isRouteElement(node: SgNode): boolean {
  return apiOf(tagNameOf(node))?.name === "Route";
}

/** Why `node` (copied to module scope) would break there: a name it uses is declared in a function. */
function localNameIn(node: SgNode): SgNode | null {
  for (const id of node.findAll({ rule: { kind: "identifier" } })) {
    const definition = definitionOf(id);
    if (!definition || definition.getRoot().filename() !== id.getRoot().filename()) continue;
    if (node.contains(definition)) continue;
    const inFunction = definition
      .ancestors()
      .some((a) => a.is("arrow_function") || a.is("function_declaration") || a.is("function_expression") || a.is("method_definition"));
    if (inFunction) return id;
  }
  return null;
}

function routeProblem(element: SgNode): string | null {
  if (hasSpread(element)) return `${where(element)}: a <Route> with spread props`;
  for (const [name, attr] of attributesOf(element)) {
    if (!ROUTE_ATTRIBUTES.has(name)) return `${where(attr)}: <Route ${name}> has no 2.x route key`;
    const value = attributeValue(attr);
    if (!value) return `${where(attr)}: <Route ${name}> without a value`;
    const local = localNameIn(value);
    if (local) return `${where(local)}: \`${local.text()}\` is declared inside a function, and routes move to module scope`;
  }
  for (const child of contentOf(element)) {
    if (!isRouteElement(child)) return `${where(child)}: a <Route> may only contain <Route>s`;
    const problem = routeProblem(child);
    if (problem) return problem;
  }
  return null;
}

/** Why a 1.x router element can't become `createRouter`, or null when it can. */
export function routerProblem(router: Router): string | null {
  const allowed = ROUTER_ATTRIBUTES[router.api];
  if (!allowed) return `${where(router.node)}: not a 1.x router element`;
  if (hasSpread(router.node)) return `${where(router.node)}: a <${router.api}> with spread props`;
  for (const [name, value] of router.options) {
    if (!allowed.has(name)) return `${where(value)}: <${router.api} ${name}> has no 2.x equivalent`;
    if (name === "preload" && value.is("jsx_attribute")) continue; // bare `preload`
    if (name === "preload" && !["true", "false"].includes(value.text())) {
      return `${where(value)}: <${router.api} preload> must be true or false to pick the link preloading`;
    }
    if (name === "url") continue; // stays on the element
    const local = localNameIn(value);
    if (local) return `${where(local)}: \`${local.text()}\` is declared inside a function, and createRouter moves to module scope`;
  }
  const content = contentOf(router.node);
  const expressions = content.filter((c) => c.is("jsx_expression"));
  if (expressions.length > 1 || (expressions.length === 1 && content.length > 1)) {
    return `${where(router.node)}: mixes a routes expression with other children`;
  }
  if (expressions.length === 1 && router.routesNode) {
    const local = localNameIn(router.routesNode);
    if (local) return `${where(local)}: \`${local.text()}\` is declared inside a function, and createRouter moves to module scope`;
  }
  for (const child of content) {
    if (child.is("jsx_expression")) continue;
    if (!isRouteElement(child)) return `${where(child)}: a <${router.api}> may only contain <Route>s or a routes array`;
    const problem = routeProblem(child);
    if (problem) return problem;
  }
  return null;
}

/** Why a 1.x `<A>` can't become `<a>`, or null when it can. */
export function linkProblem(link: Link): string | null {
  if (link.api !== "A") return `${where(link.node)}: not a 1.x <A>`;
  if (hasSpread(link.node)) return `${where(link.node)}: an <A> with spread props may carry activeClass or end`;
  for (const name of ["activeClass", "inactiveClass", "end"]) {
    const attr = link.attributes.get(name);
    if (attr) return `${where(attr)}: <A ${name}> styling moves to CSS on [data-active] or [aria-current="page"]`;
  }
  return null;
}

/** The node a function returns `node` from, as its concise body or in a `return`, or null. */
function returnedFrom(node: SgNode): { place: SgNode; kind: "body" | "return" } | null {
  let current = node;
  while (current.parent()?.is("parenthesized_expression")) current = current.parent()!;
  const parent = current.parent();
  if (parent?.is("arrow_function") && parent.field("body")?.key() === current.key()) return { place: current, kind: "body" };
  if (parent?.is("return_statement")) return { place: parent, kind: "return" };
  return null;
}

/** Why a 1.x `<Navigate>` can't become a `useNavigate()` call, or null when it can. */
export function navigateProblem(navigation: Navigation): string | null {
  if (navigation.kind !== "element") return `${where(navigation.node)}: not a <Navigate> element`;
  if (hasSpread(navigation.node)) return `${where(navigation.node)}: a <Navigate> with spread props`;
  const to = navigation.toNode;
  if (!to) return `${where(navigation.node)}: a <Navigate> without href`;
  if (to.is("arrow_function") || to.is("function_expression")) {
    return `${where(to)}: a <Navigate> whose href is a function needs useLocation(); rewrite by hand`;
  }
  if (!returnedFrom(navigation.node)) {
    return `${where(navigation.node)}: only a <Navigate> that a component returns becomes a navigate() call during setup`;
  }
  return null;
}

/** Why a `createAsync` call can't become `createMemo`, or null when it can. */
export function createAsyncProblem(call: SgNode): string | null {
  if (apiOf(call.field("function"))?.name !== "createAsync") return `${where(call)}: not a createAsync call`;
  const [, options] = args(call);
  if (options) return `${where(options)}: createAsync options (initialValue, deferStream) have no createMemo equivalent; rewrite by hand`;
  return null;
}

// ---- The import plan ------------------------------------------------------------------

interface Plan {
  edits: Change[];
  createRouter: string;
  hashHistory: string;
  memoryHistory: string;
  intentPreload: string;
  useNavigate: string;
  createMemo: string;
  routerNames: Map<string, string>;
}

const plans = new WeakMap<SgRoot, Plan>();

interface Specifier {
  node: SgNode;
  imported: string;
  local: string;
  localNode: SgNode;
  type: boolean;
}

function specifiersOf(statement: SgNode): Specifier[] {
  return statement.findAll({ rule: { kind: "import_specifier" } }).map((node) => {
    const name = node.field("name")!;
    const alias = node.field("alias") ?? name;
    return { node, imported: unquote(name.text()), local: alias.text(), localNode: alias, type: /^type\s/.test(node.text()) };
  });
}

function specifierText(imported: string, local: string, type = false): string {
  return `${type ? "type " : ""}${imported === local ? imported : `${imported} as ${local}`}`;
}

/** The innermost JSX element `node` is the tag name of, or null. */
function elementOfTag(node: SgNode): SgNode | null {
  let current: SgNode | null = node.parent();
  while (current && (current.is("member_expression") || current.is("nested_identifier"))) current = current.parent();
  if (current?.is("jsx_opening_element") || current?.is("jsx_closing_element")) return current.parent();
  if (current?.is("jsx_self_closing_element")) return current;
  return null;
}

function planFor(root: SgNode): Plan {
  const sgRoot = root.getRoot();
  const cached = plans.get(sgRoot);
  if (cached) return cached;
  const program = sgRoot.root();
  const statements = program
    .children()
    .filter((s) => s.is("import_statement") && unquote(s.field("source")?.text() ?? "") === ROUTER);

  const m1 = read();
  const routers = m1.findRouters(program).filter((r) => !routerProblem(r));
  const routerKeys = new Set(routers.map((r) => r.node.key()));
  const links = new Set(m1.findLinks(program).filter((l) => !linkProblem(l)).map((l) => l.node.key()));
  const navigations = m1.findNavigations(program).filter((n) => n.kind === "element" && !navigateProblem(n));
  const navigationKeys = new Set(navigations.map((n) => n.node.key()));
  const asyncs = m1.findApiCalls(program, ["createAsync"]).filter(({ node }) => !createAsyncProblem(node));
  const asyncCallees = new Set(asyncs.map(({ node }) => node.field("function")!.key()));

  const edits: Change[] = [];
  const kept: string[] = [];
  const dropped = new Set<string>();
  const webNames: { name: string; local: string }[] = [];
  const handled = (spec: Specifier, uses: SgNode[]): boolean => {
    switch (spec.imported) {
      case "Router":
      case "HashRouter":
      case "MemoryRouter":
      case "StaticRouter":
        return uses.every((u) => routerKeys.has(elementOfTag(u)?.key() ?? ""));
      case "Route":
        return uses.every((u) => routers.some((r) => r.node.contains(u)));
      case "A":
        return uses.every((u) => links.has(elementOfTag(u)?.key() ?? ""));
      case "Navigate":
        return uses.every((u) => navigationKeys.has(elementOfTag(u)?.key() ?? ""));
      case "createAsync":
        return uses.every((u) => asyncCallees.has(u.key()));
      default:
        return false;
    }
  };

  let first: SgNode | null = null;
  for (const statement of statements) {
    if (statement.find({ rule: { kind: "namespace_import" } })) {
      fail(statement, "a namespace import of @solidjs/router; import names one by one before migrating");
    }
    first ??= statement;
    const specs = specifiersOf(statement);
    const out: string[] = [];
    for (const spec of specs) {
      const uses = usesOf(spec.localNode);
      if (UNMIGRATABLE.includes(spec.imported) && uses.length) {
        fail(uses[0]!, `\`${spec.imported}\` has no 2.x equivalent; rewrite this use by hand`);
      }
      if (UNMIGRATABLE.includes(spec.imported) || (uses.length > 0 && handled(spec, uses)) || (uses.length === 0 && spec.imported in { Router: 1, HashRouter: 1, MemoryRouter: 1, StaticRouter: 1, Route: 1, A: 1, Navigate: 1, createAsync: 1 })) {
        dropped.add(spec.local);
        continue;
      }
      const renamed = RENAMED[spec.imported];
      if (renamed) {
        if (spec.local !== spec.imported || freshName(program, renamed) !== renamed) {
          out.push(specifierText(renamed, spec.local, spec.type));
        } else {
          out.push(specifierText(renamed, renamed, spec.type));
          for (const use of uses) edits.push(replace(use, renamed));
        }
        continue;
      }
      const moved = MOVED_TO_WEB[spec.imported];
      if (moved) {
        webNames.push({ name: moved, local: spec.local === spec.imported ? moved : spec.local });
        if (spec.local === spec.imported && moved !== spec.imported) for (const use of uses) edits.push(replace(use, moved));
        continue;
      }
      out.push(specifierText(spec.imported, spec.local, spec.type));
    }
    if (statement !== first) {
      edits.push(out.length ? replace(statement, importText(out, ROUTER, statement)) : remove(statement));
    } else {
      kept.push(...out);
    }
  }

  // Names the element helpers add. A dropped 1.x name is free for its 2.x replacement.
  const taken = new Set<string>();
  const fresh = (name: string) => {
    let candidate = dropped.has(name) ? name : freshName(program, name);
    for (let i = 2; taken.has(candidate); i++) candidate = freshName(program, `${name}${i}`);
    taken.add(candidate);
    return candidate;
  };
  const existing = (imported: string) => first && specifiersOf(first).find((s) => s.imported === imported && !dropped.has(s.local))?.local;
  const added: string[] = [];
  const need = (imported: string, wanted: boolean): string => {
    if (!wanted) return imported;
    const local = existing(imported);
    if (local) return local;
    const name = fresh(imported);
    added.push(specifierText(imported, name));
    return name;
  };
  const plan: Plan = {
    edits,
    createRouter: need("createRouter", routers.length > 0),
    hashHistory: need("hashHistory", routers.some((r) => r.api === "HashRouter")),
    memoryHistory: need("memoryHistory", routers.some((r) => r.api === "MemoryRouter")),
    intentPreload: need("intentPreload", routers.some((r) => r.options.get("preload")?.text() !== "false")),
    useNavigate: need("useNavigate", navigations.length > 0),
    createMemo: "createMemo",
    routerNames: new Map(),
  };
  for (const router of routers) {
    const local = tagNameOf(router.node)!.text();
    // 2.x's convention is `Router`; a dropped `<Router>`'s own local name (an alias) is kept.
    plan.routerNames.set(router.node.key(), fresh(router.api === "Router" && dropped.has(local) && !taken.has(local) ? local : "Router"));
  }
  const others: { from: string; names: { name: string; local: string }[] }[] = [];
  if (webNames.length) others.push({ from: "@solidjs/web", names: webNames });
  // Not ensureImport: its insertion after the last import overlaps that import's removal (GAPS.md).
  if (asyncs.length) {
    const existingMemo = importOf(program, "solid-js")?.specs.find((s) => s.imported === "createMemo")?.local;
    plan.createMemo = existingMemo ?? fresh("createMemo");
    if (!existingMemo) others.push({ from: "solid-js", names: [{ name: "createMemo", local: plan.createMemo }] });
  }

  // New statements go where the router import was, so no edit lands inside another.
  const fresh_statements: string[] = [];
  for (const { from, names } of others) {
    const statement = importOf(program, from);
    const wanted = names.map((n) => specifierText(n.name, n.local));
    if (statement) {
      const current = statement.specs.map((s) => specifierText(s.imported, s.local, s.type));
      edits.push(replace(statement.node, importText([...new Set([...current, ...wanted])], from, statement.node)));
    } else fresh_statements.push(importText(wanted, from, first));
  }
  const specs = [...kept, ...added];
  const texts = [...(specs.length ? [importText(specs, ROUTER, first)] : []), ...fresh_statements];
  if (first) edits.push(texts.length ? replace(first, texts.join("\n")) : remove(first));
  else if (texts.length) edits.push(insertBefore(program.children()[0]!, texts.join("\n")));
  plans.set(sgRoot, plan);
  return plan;
}

function importOf(program: SgNode, from: string): { node: SgNode; specs: Specifier[] } | null {
  const node = program
    .children()
    .find((s) => s.is("import_statement") && unquote(s.field("source")?.text() ?? "") === from && !s.find({ rule: { kind: "namespace_import" } }) && !/^import\s+type\s/.test(s.text()));
  return node ? { node, specs: specifiersOf(node) } : null;
}

function importText(specifiers: string[], from: string, like: SgNode | null): string {
  const quote = like?.field("source")?.text()[0] === "'" ? "'" : '"';
  const semi = like ? (like.text().trimEnd().endsWith(";") ? ";" : "") : ";";
  return `import { ${specifiers.join(", ")} } from ${quote}${from}${quote}${semi}`;
}

// ---- Edit helpers ---------------------------------------------------------------------

/**
 * 1.x imports of `@solidjs/router` → 2.x: renames (`cache` → `query`,
 * `action` → `formAction`, `useCurrentMatches` → `useRouteMatches`), moves
 * (`redirect`, `reload`, `json` → `respond` from `@solidjs/web`), drops the
 * components `migrateRouter`, `migrateLink` and `migrateNavigate` replace
 * (only when every use of them can migrate), and adds what those helpers use.
 * Commit it together with them: they share its names.
 *
 * @throws for a namespace import, and for uses of exports 2.x removed with no
 * mechanical replacement (`useSubmission`, `createAsyncStore`, ...).
 */
export function migrateImports(root: SgNode): Change[] {
  return planFor(root).edits;
}

function holes() {
  const values: Record<string, Value> = {};
  let n = 0;
  return {
    values,
    hole(node: SgNode): string {
      const key = `V${n++}`;
      values[key] = node;
      return `$${key}`;
    },
  };
}

function routeTemplate(element: SgNode, h: ReturnType<typeof holes>): string {
  const attrs = attributesOf(element);
  const parts: string[] = [];
  for (const [attr, key] of [["path", "path"], ["component", "component"], ["preload", "preload"], ["load", "preload"], ["matchFilters", "matchFilters"], ["info", "info"]] as const) {
    const node = attrs.get(attr);
    if (node) parts.push(`${key}: ${h.hole(attributeValue(node)!)}`);
  }
  const children = contentOf(element);
  if (children.length) parts.push(`children: [${children.map((c) => routeTemplate(c, h)).join(", ")}]`);
  return `{ ${parts.join(", ")} }`;
}

/**
 * A 1.x `<Router>` (or `<HashRouter>`, `<MemoryRouter>`, `<StaticRouter>`)
 * with `<Route>` children → a module-level `createRouter({ routes })` and
 * `<Router>{(props) => <Root {...props} />}</Router>`. `root` becomes the
 * render-prop child, `rootPreload` the `preload` option, the history the
 * `history` option, and 1.x's hover preloading `preloadLinks: intentPreload()`
 * (unless `preload={false}`). Commit with `migrateImports`.
 *
 * @throws when the router has props 2.x lacks, spread props, children other
 * than `<Route>`s or one routes array, or routes that use names declared
 * inside a function (they can't move to module scope).
 */
export function migrateRouter(router: Router): Change[] {
  const problem = routerProblem(router);
  if (problem) throw new Error(problem);
  const plan = planFor(router.node);
  const name = plan.routerNames.get(router.node.key())!;
  const h = holes();
  const config: string[] = [];
  const content = contentOf(router.node);
  if (router.routesNode && content.length === 1 && content[0]!.is("jsx_expression")) {
    config.push(`  routes: ${h.hole(router.routesNode)},`);
  } else {
    const routes = content.map((r) => `    ${routeTemplate(r, h)},`);
    config.push(routes.length ? `  routes: [\n${routes.join("\n")}\n  ],` : "  routes: [],");
  }
  for (const [attr, key] of [["base", "base"], ["rootPreload", "preload"], ["rootLoad", "preload"], ["singleFlight", "singleFlight"], ["transformUrl", "transformUrl"], ["actionBase", "actionBase"], ["explicitLinks", "explicitLinks"], ["scrollRestoration", "scrollRestoration"]] as const) {
    const value = router.options.get(attr);
    if (value) config.push(`  ${key}: ${value.is("jsx_attribute") ? "true" : h.hole(value)},`);
  }
  if (router.api === "HashRouter") config.push(`  history: ${plan.hashHistory}(),`);
  if (router.api === "MemoryRouter") config.push(`  history: ${plan.memoryHistory}(),`);
  if (router.options.get("preload")?.text() !== "false") config.push(`  preloadLinks: ${plan.intentPreload}(),`);

  let statement = router.node;
  while (statement.parent() && !statement.parent()!.is("program")) statement = statement.parent()!;
  const declaration = code(`const ${name} = ${plan.createRouter}({\n${config.join("\n")}\n});`, h.values);

  const url = router.options.get("url");
  const urlAttr = url ? ` url={${h.hole(url)}}` : "";
  const root = router.rootNode;
  let element: string;
  if (!root) element = `<${name}${urlAttr} />`;
  else if ((root.is("identifier") || root.is("member_expression")) && NAME.test(root.text().replace(/\./g, "_"))) {
    element = `<${name}${urlAttr}>{(props) => <${root.text()} {...props} />}</${name}>`;
  } else element = `<${name}${urlAttr}>{${h.hole(root)}}</${name}>`;

  return [insertBefore(statement, declaration), replace(router.node, code(element, h.values))];
}

/**
 * A 1.x `<A>` → a plain `<a>`: `noScroll` becomes `noscroll`, and a
 * non-string `state` is serialized with `JSON.stringify` (2.x takes a JSON
 * string). 1.x gave every `<A>` an `active` or `inactive` class; 2.x marks
 * links with `[data-active]` and `aria-current` instead, so CSS on those
 * classes needs updating.
 *
 * @throws for `activeClass`, `inactiveClass`, `end`, and spread props.
 */
export function migrateLink(link: Link): Change[] {
  const problem = linkProblem(link);
  if (problem) throw new Error(problem);
  const edits: Change[] = [];
  const open = tagNameOf(link.node)!;
  edits.push(replace(open, "a"));
  if (link.node.is("jsx_element")) edits.push(replace(link.node.field("close_tag")!.field("name")!, "a"));
  const noScroll = link.attributes.get("noScroll");
  if (noScroll) edits.push(replace(noScroll.child(0)!, "noscroll"));
  const state = link.attributes.get("state");
  const value = state ? attributeValue(state) : null;
  if (value && !value.is("string") && !value.is("template_string")) {
    edits.push(replace(value, code("JSON.stringify($V)", { V: value })));
  }
  return edits;
}

/**
 * A 1.x `<Navigate href>` that a component returns → a `useNavigate()` call
 * during setup with `{ replace: true }` (what `<Navigate>` did), then
 * `return null`. Commit with `migrateImports`.
 *
 * @throws for a function `href`, and for a `<Navigate>` nested in other JSX.
 */
export function migrateNavigate(navigation: Navigation): Change[] {
  const problem = navigateProblem(navigation);
  if (problem) throw new Error(problem);
  const plan = planFor(navigation.node);
  const { place, kind } = returnedFrom(navigation.node)!;
  const values: Record<string, Value> = { TO: navigation.toNode! };
  let options = "{ replace: true }";
  if (navigation.optionsNode) {
    options = "{ replace: true, state: $STATE }";
    values.STATE = navigation.optionsNode;
  }
  const call = `${plan.useNavigate}()($TO, ${options});`;
  return [replace(place, code(kind === "body" ? `{\n  ${call}\n  return null;\n}` : `${call}\nreturn null;`, values))];
}

/**
 * `createAsync(fn)` → `createMemo(fn)` (Solid 2 memos take async functions).
 * Commit with `migrateImports`.
 *
 * @throws when the call passes options.
 */
export function migrateCreateAsync(call: SgNode): Change[] {
  const problem = createAsyncProblem(call);
  if (problem) throw new Error(problem);
  return [replace(call.field("function")!, planFor(call).createMemo)];
}

