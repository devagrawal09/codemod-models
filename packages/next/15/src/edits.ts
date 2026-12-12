// The write side: helpers that return changes for commitChanges(), never commit.
import type { Edit, SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { code, insertAfter, insertBefore, remove, replace } from "codemod/ast-edit";
import { moveFile, type FileChange } from "codemod/files";
import { files } from "codemod/files";
import {
  appPathForPagesFile,
  movedHref,
  parseSegment,
  relativeSpecifier,
  urlPath,
} from "./paths.ts";
import { appOf, type NextApp, type NextOptions } from "./project.ts";
import {
  findDataFetching,
  findNavigations,
  findRequestApis,
  findRouteProps,
  findSegmentConfig,
  routeOf,
  type RequestApiUse,
  type RouteProps,
  type SegmentConfigKey,
} from "./read.ts";
import {
  directivesOf,
  enclosingFunction,
  fileOf,
  findExports,
  findNextImports,
  languageOfPath,
  localDeclaration,
  parseFile,
  stringValue,
  where,
} from "./syntax.ts";

export type Change = Edit | FileChange;

const SCRIPT = /\.(tsx?|jsx?|mts|cts|mjs|cjs)$/;

function scriptFiles(app: NextApp): string[] {
  const prefix = app.dir === "." ? "" : `${app.dir}/`;
  return files.list(`${prefix}**/*`).filter((f) => SCRIPT.test(f) && !f.includes("node_modules/") && !f.includes(".next/"));
}

function stripExt(path: string): string {
  return path.replace(SCRIPT, "").replace(/\/index$/, "");
}

/** A string literal with new text, keeping its quotes. */
function replaceString(node: SgNode, text: string): Edit {
  const quote = node.text()[0];
  return node.replace(`${quote}${text}${quote}`);
}

/**
 * The specifier `importer` should use for `target` once files move, keeping
 * the specifier's style: relative stays relative, an alias or a package path
 * keeps its prefix and only its tail changes. Null when it doesn't change.
 */
function rewrittenSpecifier(specifier: string, oldImporter: string, newImporter: string, oldTarget: string, newTarget: string): string | null {
  const keepExt = /\.(m|c)?[jt]sx?$/.test(specifier);
  const ext = keepExt ? specifier.slice(specifier.lastIndexOf(".")) : "";
  if (specifier.startsWith(".")) {
    let next = relativeSpecifier(newImporter, newTarget);
    if (/\/index$/.test(stripExt(oldTarget) + "/index") && !/index$/.test(specifier.replace(/\.[^./]+$/, "")) && /\/index\.[^/]+$/.test(newTarget)) {
      next = next.replace(/\/index$/, "");
    }
    next += ext;
    return next === specifier ? null : next;
  }
  // An alias: replace the longest tail of the old path the specifier ends with.
  const oldParts = stripExt(oldTarget).split("/");
  const newParts = stripExt(newTarget).split("/");
  const bare = keepExt ? specifier.slice(0, -ext.length) : specifier;
  for (let n = oldParts.length; n > 0; n--) {
    const tail = oldParts.slice(-n).join("/");
    if (bare === tail || bare.endsWith("/" + tail)) {
      const head = bare.slice(0, bare.length - tail.length);
      const newTail = newParts.slice(newParts.length - n - (newParts.length - oldParts.length)).join("/");
      const next = head + newTail + ext;
      return next === specifier ? null : next;
    }
  }
  return null;
}

/** The string node holding `specifier` in an import site. */
function specifierNode(site: SgNode, specifier: string): SgNode | null {
  if (site.kind() === "string" && stringValue(site) === specifier) return site;
  return site.findAll({ rule: { kind: "string" } }).find((s) => stringValue(s) === specifier) ?? null;
}

/**
 * Moves files and fixes every import that reaches them or leaves them.
 * `moves` maps old paths to new ones (relative to the target).
 */
export function moveModules(moves: ReadonlyMap<string, string>, app: NextApp): Change[] {
  const changes: Change[] = [];
  for (const [from, to] of moves) changes.push(moveFile(from, to));
  const edited = new Set<string>();
  for (const [from, to] of moves) {
    const lang = languageOfPath(from);
    if (!lang) continue;
    const root = parseFile(from).root();
    const sym = symbols(lang);
    // Imports inside the moved file that leave it.
    for (const edge of sym.imports.get(root) ?? []) {
      const target = edge.node.getRoot().relativeFilename();
      const newTarget = moves.get(target) ?? target;
      const next = rewrittenSpecifier(edge.specifier, from, to, target, newTarget);
      const str = next && specifierNode(edge.site, edge.specifier);
      if (str && !edited.has(str.id().toString() + from)) {
        edited.add(str.id().toString() + from);
        changes.push(replaceString(str, next!));
      }
    }
    // Files that import the moved file, when they stay where they are.
    for (const edge of sym.importers.get(root) ?? []) {
      const importer = edge.node.getRoot().relativeFilename();
      if (moves.has(importer)) continue;
      const next = rewrittenSpecifier(edge.specifier, importer, importer, from, to);
      const str = next && specifierNode(edge.site, edge.specifier);
      if (str) changes.push(replaceString(str, next!));
    }
  }
  return changes;
}

/**
 * Moves the route at `from` to `to` in `node`'s app: every file of the
 * route's directory (and the pages router's `from.tsx`), imports into and out
 * of them, and every literal path that navigates under it (`<Link href>`,
 * `router.push`, `redirect`, `NextResponse.redirect`). Paths are as the file
 * system spells them under the router's directory: `/blog/[slug]`,
 * `/(shop)/cart`. Dynamic segments keep their values by name.
 *
 * ```ts
 * commitChanges(moveRoute(root, "/blog/[slug]", "/posts/[slug]"));
 * ```
 */
export function moveRoute(node: SgNode | string, from: string, to: string, options: NextOptions = {}): Change[] {
  const app = appOf(typeof node === "string" ? node : fileOf(node), options);
  const trim = (p: string) => p.split("/").filter(Boolean).join("/");
  const [fromDir, toDir] = [trim(from), trim(to)];
  const moves = new Map<string, string>();
  for (const routesDir of [app.appDir, app.pagesDir]) {
    if (!routesDir) continue;
    const base = `${routesDir}/${fromDir}`;
    // Not files.list(`${base}/**/*`): its globs read `[slug]` as a character class.
    for (const file of files.list(`${routesDir}/**/*`)) {
      if (file.startsWith(base + "/")) moves.set(file, `${routesDir}/${toDir}${file.slice(base.length)}`);
    }
    if (routesDir === app.pagesDir) {
      for (const ext of app.pageExtensions) {
        if (files.exists(`${base}.${ext}`)) moves.set(`${base}.${ext}`, `${routesDir}/${toDir}.${ext}`);
      }
    }
  }
  if (!moves.size) throw new Error(`moveRoute: no route at ${from} in ${app.dir === "." ? "the app" : app.dir}`);
  for (const target of moves.values()) {
    if (files.exists(target)) throw new Error(`moveRoute: ${target} already exists`);
  }
  const changes = moveModules(moves, app);
  const fromUrl = urlPath(fromDir.split("/").filter(Boolean).map(parseSegment));
  const toUrl = urlPath(toDir.split("/").filter(Boolean).map(parseSegment));
  if (fromUrl !== toUrl) changes.push(...rewriteHrefs(app, fromUrl, toUrl));
  return changes;
}

/** Every literal navigation under `fromUrl` in the app, pointed at `toUrl`. */
export function rewriteHrefs(app: NextApp, fromUrl: string, toUrl: string): Edit[] {
  const firstStatic = fromUrl.split("/").find((p) => p && !p.startsWith("["));
  const edits: Edit[] = [];
  for (const file of scriptFiles(app)) {
    const text = files.read(file);
    if (firstStatic && !text.includes(firstStatic)) continue;
    for (const nav of findNavigations(parseFile(file).root())) {
      const next = movedHref(nav.href, fromUrl, toUrl);
      if (next !== null && next !== nav.href) edits.push(replaceString(nav.node, next));
    }
  }
  return edits;
}

/** Why a pages router page can't move to the app router as it is; empty when it can. */
export function pagesRouteBlockers(node: SgNode, options: NextOptions = {}): string[] {
  const route = routeOf(node, options);
  const reasons: string[] = [];
  if (!route || route.router !== "pages") return [`${fileOf(node)} is not a pages router file`];
  if (route.kind === "api") reasons.push("a pages API route takes (req, res); an app route handler takes a Request and returns a Response");
  else if (route.kind !== "page") reasons.push(`pages/${route.file.split("/").pop()} wraps every page; it becomes a layout or special file, not a route`);
  for (const data of findDataFetching(node)) {
    reasons.push(`${data.kind} at ${where(data.declarationNode)} has no app router equivalent in place; the page's data must be fetched in a server component`);
  }
  for (const imp of findNextImports(node)) {
    if (imp.module === "next/router") reasons.push(`next/router (${imp.local}) at ${where(imp.node)} doesn't work in the app router; use next/navigation`);
    if (imp.module === "next/head") reasons.push(`next/head at ${where(imp.node)} doesn't work in the app router; use metadata`);
    if (imp.module === "next/amp") reasons.push(`next/amp at ${where(imp.node)} has no app router support`);
  }
  return reasons;
}

/**
 * Moves a pages router page to the app router: `pages/blog/[slug].tsx` to
 * `app/blog/[slug]/page.tsx`, imports fixed both ways, `"use client"` added
 * (a pages router page runs on the client as well as the server, as a client
 * component does). Throws, with every reason, when the page uses what the
 * app router doesn't have (see `pagesRouteBlockers`).
 */
export function movePagesRouteToApp(node: SgNode, options: NextOptions & { appDir?: string } = {}): Change[] {
  const blockers = pagesRouteBlockers(node, options);
  if (blockers.length) throw new Error(`${fileOf(node)} can't move to the app router:\n- ${blockers.join("\n- ")}`);
  const route = routeOf(node, options)!;
  const app = appOf(fileOf(node), options);
  const appDir = options.appDir ?? app.appDir ?? app.pagesDir!.replace(/pages$/, "app");
  const target = appPathForPagesFile(route, appDir)!;
  if (files.exists(target)) throw new Error(`${fileOf(node)} can't move to ${target}: it exists`);
  const changes = moveModules(new Map([[route.file, target]]), app);
  changes.push(...addDirective(node, "use client"));
  return changes;
}

/** Puts `"use client"` (or another directive) at the top of the file; nothing when it is there. */
export function addDirective(node: SgNode, directive: "use client" | "use server" | "use cache"): Edit[] {
  const root = node.getRoot().root();
  if (directivesOf(root).some((d) => d.value === directive)) return [];
  const first = root.children().find((c) => c.kind() !== "comment" && c.kind() !== "hash_bang_line");
  if (!first) return [replace(root, code(`"${directive}";\n`))];
  return [insertBefore(first, code(`"${directive}";`))];
}

/** `async` added to a function that isn't, as an edit on its first token. */
function makeAsync(fn: SgNode): Edit | null {
  if (fn.children().some((c) => c.kind() === "async")) return null;
  // The first token, not the first child: an arrow's first child is its whole parameter list, which other edits touch.
  let first = fn.child(0)!;
  while (first.child(0)) first = first.child(0)!;
  return first.replace(`async ${first.text()}`);
}

/** Whether a route function is called or referenced in its file, other than in its export. */
function usedLocally({ nameNode }: RouteProps): boolean {
  if (!nameNode) return false;
  const root = nameNode.getRoot().root();
  return root.findAll({ rule: { kind: "identifier" } }).some((id) => id.text() === nameNode.text() && id.id() !== nameNode.id()
    && id.parent()?.kind() !== "export_specifier" && id.parent()?.kind() !== "export_statement");
}

/** `titleFor(params)`, where `titleFor` is declared at the top of the same file. */
function passedToLocalFunction(node: SgNode, root: SgNode): boolean {
  const args = node.parent();
  if (args?.kind() !== "arguments") return false;
  const callee = args.parent()?.field("function");
  return callee?.kind() === "identifier" && !!localDeclaration(root, callee.text());
}

/**
 * `({ params }) => { ...params.slug }` becomes
 * `({ params: nextParams }) => { const params = await nextParams; ...params.slug }`,
 * for each destructured `params` and `searchParams` read without awaiting.
 * Refuses (no edits) an expression body, a function called in its own
 * file, a value passed anywhere but a helper of the same file, and a file
 * that already has the name `nextParams`. Adds the uses it covers to `handled`.
 */
function unwrapRouteProps(props: RouteProps, uses: RequestApiUse[], handled: Set<number>): Edit[] {
  const { functionNode: fn, patternNode: pattern } = props;
  const body = fn.field("body");
  if (pattern?.kind() !== "object_pattern" || body?.kind() !== "statement_block" || usedLocally(props)) return [];
  const first = body.children().find((c) => c.isNamed() && c.kind() !== "comment");
  if (!first) return [];
  const root = fn.getRoot().root();
  const edits: Edit[] = [];
  const lines: string[] = [];
  for (const prop of pattern.children()) {
    const key = prop.kind() === "shorthand_property_identifier_pattern" ? prop : prop.kind() === "pair_pattern" ? prop.field("key") : null;
    const local = prop.kind() === "pair_pattern" ? prop.field("value") : prop;
    if (!key || !local || (local.kind() !== "identifier" && local.kind() !== "shorthand_property_identifier_pattern") || local.text().includes("$")) continue;
    const api = key.text();
    if (api !== "params" && api !== "searchParams") continue;
    const mine = uses.filter((u) => u.functionNode?.id() === fn.id() && u.api === api && u.node.kind() === "identifier" && u.node.text() === local.text());
    if (!mine.length || mine.every((u) => u.access === "awaited")) continue;
    if (mine.some((u) => u.access === "passed" && !passedToLocalFunction(u.node, root))) continue;
    const fresh = `next${api[0].toUpperCase()}${api.slice(1)}`;
    if (new RegExp(`\\b${fresh}\\b`).test(root.text())) continue;
    edits.push(prop.kind() === "pair_pattern" ? local.replace(fresh) : prop.replace(`${api}: ${fresh}`));
    lines.push(`const ${local.text()} = await ${fresh};`);
    for (const u of mine) handled.add(u.node.id());
  }
  if (lines.length) edits.push(insertBefore(first, code(lines.join("\n"))));
  return edits;
}

const PROMISE_PROPS = ["params", "searchParams"];

function memberType(member: SgNode): SgNode | null {
  return member.field("type")?.children().find((c) => c.isNamed()) ?? null;
}

/** `params` and `searchParams` members of an object type or interface body that aren't typed `Promise<...>`. */
function unpromisedMembers(body: SgNode): SgNode[] {
  return body.children().filter((m) => {
    if (m.kind() !== "property_signature" || !PROMISE_PROPS.includes(m.field("name")?.text() ?? "")) return false;
    const type = memberType(m);
    return !!type && !(type.kind() === "generic_type" && type.field("name")?.text() === "Promise");
  });
}

/** Edits to make `params` and `searchParams` Promises, or null for an unknown type name. */
function promiseType(root: SgNode, type: SgNode): Edit[] | null {
  if (type.kind() === "object_type") {
    return unpromisedMembers(type).map((m) => {
      const t = memberType(m)!;
      return t.replace(`Promise<${t.text()}>`);
    });
  }
  if (type.kind() !== "type_identifier") return [];
  // A type or interface of this file: other functions may share it, so the annotation changes, not the declaration.
  const name = type.text();
  const decls = root.children()
    .map((c) => (c.kind() === "export_statement" ? c.field("declaration") : c))
    .filter((d): d is SgNode => !!d && (d.kind() === "type_alias_declaration" || d.kind() === "interface_declaration") && d.field("name")?.text() === name);
  if (decls.length !== 1 || decls[0].field("type_parameters")) return null;
  const body = decls[0].kind() === "interface_declaration" ? decls[0].field("body") : decls[0].field("value");
  if (!body || (body.kind() !== "object_type" && body.kind() !== "interface_body")) return [];
  const members = unpromisedMembers(body);
  if (!members.length) return [];
  const keys = members.map((m) => m.field("name")!.text());
  const fields = members.map((m, i) => {
    const readonly = m.children().some((c) => c.kind() === "readonly") ? "readonly " : "";
    const optional = m.children().some((c) => c.text() === "?") ? "?" : "";
    return `${readonly}${keys[i]}${optional}: Promise<${name}["${keys[i]}"]>`;
  });
  return [type.replace(`Omit<${name}, ${keys.map((k) => `"${k}"`).join(" | ")}> & { ${fields.join("; ")} }`)];
}

/**
 * Types the `params` and `searchParams` props of pages, layouts, metadata
 * functions and route handlers as Promises, as Next.js 15 passes them:
 * `{ params: { slug: string } }` becomes `{ params: Promise<{ slug: string }> }`,
 * and `props: Props` (a type or interface of this file) becomes
 * `Omit<Props, "params"> & { params: Promise<Props["params"]> }`. Leaves
 * types it doesn't know (imported, generic, intersections), client
 * components, and functions the file calls itself (their callers pass plain
 * props). Reads are left to `awaitRequestApis`.
 */
export function promiseRouteProps(node: SgNode, options: NextOptions & { reviewUnknownProps?: boolean } = {}): Edit[] {
  const root = node.getRoot().root();
  if (directivesOf(root).some((d) => d.value === "use client")) return [];
  const [start, end] = [node.range().start.index, node.range().end.index];
  const edits: Edit[] = [];
  for (const props of findRouteProps(root, options)) {
    const type = props.typeNode;
    if (!type || type.range().start.index < start || type.range().end.index > end || usedLocally(props)) continue;
    const planned = promiseType(root, type);
    if (!planned && options.reviewUnknownProps && findRequestApis(props.functionNode, options).some((use) =>
      use.functionNode?.id() === props.functionNode.id() && PROMISE_PROPS.includes(use.api))) {
      throw new Error(`${where(type)}: review async route props; cannot update the props type ${type.text()}`);
    }
    edits.push(...(planned ?? []));
  }
  return edits;
}

/**
 * Whether `node` starts a statement that follows one without a semicolon, so
 * text that makes it start with `(` needs a `;` in front: `f()` then
 * `(await cookies()).set()` on the next line reads as `f()(...)`.
 */
function needsAsiGuard(node: SgNode): boolean {
  const start = node.range().start.index;
  let statement: SgNode | null = node;
  while (statement && statement.kind() !== "expression_statement") {
    statement = statement.parent();
    if (statement && statement.range().start.index !== start) return false;
  }
  if (!statement) return false;
  // Never put an empty statement in place of an unbraced control-flow body.
  const owner = statement.parent();
  if (!owner || !["program", "statement_block", "switch_case", "switch_default"].includes(String(owner.kind()))) return false;
  const before = statement.prevAll().find((s) => s.isNamed() && s.kind() !== "comment");
  if (!before || owner.field("value")?.id() === before.id()) return false;
  // An if/loop/label can end in a bare return or expression, and a final
  // brace can belong to an object literal, not a statement block.
  let end = before;
  for (;;) {
    const child: SgNode | undefined = end.children().filter((c) => c.kind() !== "comment").at(-1);
    if (!child) return end.text() !== ";";
    if (child.text() === "}" && ["statement_block", "class_body", "switch_body"].includes(String(end.kind()))) {
      return ["function_expression", "class", "generator_function"].includes(String(end.parent()?.kind()));
    }
    end = child;
  }
}

/**
 * Awaits every request API read in `node`'s subtree (`access: "read"`):
 * `cookies()` becomes `await cookies()`, `params.slug` becomes
 * `(await params).slug` (`;(await cookies()).set()` after a line with no
 * semicolon), and the function around it becomes `async`, which
 * removes the warning Next.js 15 gives for synchronous reads. Throws for a use in a
 * client component (it can't await) or in a function Next.js doesn't call
 * itself (making it async would change what its callers get).
 */
export function awaitRequestApis(node: SgNode, options: NextOptions & { unwrapProps?: boolean; reviewPassedProps?: boolean } = {}): Edit[] {
  const all = findRequestApis(node, options);
  const root = node.getRoot().root();
  const isClient = directivesOf(root).some((d) => d.value === "use client");
  const edits: Edit[] = [];
  const asynced = new Set<number>();
  const handled = new Set<number>();
  if (options.unwrapProps && !isClient) {
    for (const props of findRouteProps(root, options)) {
      const unwrapped = unwrapRouteProps(props, all, handled);
      if (!unwrapped.length) continue;
      edits.push(...unwrapped);
      const fn = props.functionNode;
      if (!fn.children().some((c) => c.kind() === "async") && !asynced.has(fn.id())) {
        asynced.add(fn.id());
        const edit = makeAsync(fn);
        if (edit) edits.push(edit);
      }
    }
  }
  if (options.reviewPassedProps) {
    const unsafePass = all.find((use) => use.access === "passed" && PROMISE_PROPS.includes(use.api) && !handled.has(use.node.id()));
    if (unsafePass) throw new Error(`${where(unsafePass.node)}: review async route props; ${unsafePass.api} is passed on without being awaited`);
  }
  const uses = all.filter((u) => u.access === "read" && !handled.has(u.node.id()));
  if (!uses.length) return edits;
  if (isClient) {
    throw new Error(`${where(uses[0].node)}: ${uses[0].api} in a client component can't be awaited; read it with useParams/useSearchParams or pass it down from a server component`);
  }
  const route = routeOf(root, options);
  const nextCalls = new Set(findRouteProps(root, options).map((props) => props.functionNode.id()));
  for (const entry of route ? findExports(root).filter((entry) => {
    if (route.router === "pages") {
      return route.kind === "api" ? entry.name === "default"
        : ["getServerSideProps", "getStaticProps", "getStaticPaths"].includes(entry.name);
    }
    if (route.kind === "route") return ["GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"].includes(entry.name);
    if (["page", "layout"].includes(route.kind) && ["generateMetadata", "generateViewport", "generateStaticParams"].includes(entry.name)) return true;
    return entry.name === "default" && ["page", "layout", "template", "default", "not-found", "forbidden", "unauthorized"].includes(route.kind);
  }) : []) if (entry.functionNode) nextCalls.add(entry.functionNode.id());

  for (const use of uses) {
    const fn = enclosingFunction(use.node);
    if (!fn) throw new Error(`${where(use.node)}: ${use.api} at the top level of a module can't be awaited`);
    const body = fn.field("body");
    if (!body || use.node.range().start.index < body.range().start.index) {
      throw new Error(`${where(use.node)}: ${use.api} in a function parameter can't be awaited`);
    }
    const isAsync = fn.children().some((c) => c.kind() === "async");
    if (!isAsync && fn.id() !== use.functionNode?.id()) {
      throw new Error(`${where(use.node)}: ${use.api} in a synchronous callback can't be awaited; unwrap the prop in the route function first`);
    }
    if (!isAsync && !nextCalls.has(fn.id())) {
      throw new Error(`${where(use.node)}: ${use.api} is read in a function Next.js doesn't call itself; making it async changes what its callers get`);
    }
    const parent = use.node.parent();
    const wrapped = parent?.kind() === "member_expression" || parent?.kind() === "call_expression" && parent.field("function")?.id() === use.node.id()
      ? `${needsAsiGuard(use.node) ? ";" : ""}(await ${use.node.text()})`
      : `await ${use.node.text()}`;
    edits.push(use.node.replace(wrapped));
    if (!isAsync && !asynced.has(fn.id())) {
      asynced.add(fn.id());
      const edit = makeAsync(fn);
      if (edit) edits.push(edit);
    }
  }
  return edits;
}

/** Sets a route segment config export (`export const dynamic = "force-static"`); `value` is code text. */
export function setSegmentConfig(node: SgNode, key: SegmentConfigKey, value: string): Edit[] {
  const existing = findSegmentConfig(node).find((c) => c.key === key);
  if (existing?.node) return [replace(existing.node, code(value))];
  if (existing) throw new Error(`${where(existing.exportNode)}: ${key} is exported but not as a const we can edit`);
  const root = node.getRoot().root();
  const statements = root.children().filter((c) => c.kind() !== "comment");
  const lastImport = statements.filter((c) => c.kind() === "import_statement").at(-1);
  const lastDirective = directivesOf(root).at(-1)?.node;
  const anchor = lastImport ?? lastDirective;
  const decl = code(`export const ${key} = ${value};`);
  if (anchor) return [insertAfter(anchor, decl)];
  if (statements[0]) return [insertBefore(statements[0], decl)];
  return [replace(root, decl)];
}

/**
 * Points every import of `from` in the file at `to`, keeping local names:
 * `{ useRouter } from "next/router"` to `{ useRouter } from "next/navigation"`,
 * or `unstable_after` to `after` in next/server (uses are renamed when the
 * local name was the imported one). Moves the specifier to an existing import of
 * `to.module` when there is one.
 */
export function replaceNextImport(
  node: SgNode,
  from: { module: string; imported: string },
  to: { module: string; imported: string },
): Edit[] {
  const root = node.getRoot().root();
  const imports = findNextImports(root);
  const matches = imports.filter((i) => i.module === from.module && i.imported === from.imported);
  if (!matches.length) return [];
  const edits: Edit[] = [];
  for (const imp of matches) {
    if (imp.imported === "*" || imp.imported === "default" || to.imported === "default") {
      throw new Error(`${where(imp.node)}: replaceNextImport moves named imports; ${imp.local} is a ${imp.imported === "*" ? "namespace" : "default"} import`);
    }
    const keepsName = imp.local !== imp.imported;
    const specText = `${imp.typeOnly && !/^import\s+type\b/.test(imp.node.text()) ? "type " : ""}${to.imported}${keepsName ? ` as ${imp.local}` : ""}`;
    const siblings = imports.filter((i) => i.node.id() === imp.node.id());
    const sameModule = imports.find((i) => i.module === to.module && i.node.id() !== imp.node.id() && !i.typeOnly === !imp.typeOnly && i.imported !== "*" && i.imported !== "default");
    if (from.module === to.module) {
      edits.push(imp.localNode.parent()!.replace(specText));
    } else if (siblings.length === 1 && !sameModule) {
      const source = imp.node.field("source")!;
      edits.push(replaceString(source, to.module));
      if (to.imported !== from.imported) {
        const spec = imp.localNode.parent()!;
        edits.push(spec.replace(specText));
      }
    } else {
      // Take the specifier out and add it where `to.module` is imported.
      const spec = imp.localNode.parent()!;
      if (siblings.length === 1) edits.push(remove(imp.node));
      else edits.push(remove(spec));
      if (sameModule) {
        // insertAfter() on a specifier adds a line, not a list item.
        const lastSpec = sameModule.localNode.parent()!.parent()!.findAll({ rule: { kind: "import_specifier" } }).at(-1)!;
        edits.push(lastSpec.replace(`${lastSpec.text()}, ${specText}`));
      } else {
        edits.push(insertAfter(imp.node, code(`import { ${specText} } from "${to.module}";`)));
      }
    }
    if (!keepsName && to.imported !== from.imported) {
      const lang = languageOfPath(fileOf(root))!;
      for (const ref of symbols(lang).references.get(imp.localNode) ?? []) {
        if (ref.node.id() !== imp.localNode.id() && fileOf(ref.node) === fileOf(root)) edits.push(ref.node.replace(to.imported));
      }
    }
  }
  return edits;
}

