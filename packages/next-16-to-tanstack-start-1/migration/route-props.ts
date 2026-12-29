// Preserve the public route helpers formerly loaded by next-env.d.ts.
import { parse } from "codemod/ast-grep";
import type { SgNode } from "codemod/ast-grep";
import { parseSegment, urlPath } from "@codemod-models/next-16";
import type { AppRouterFile, AppRouterApp as NextApp, Flag, Segment } from "@codemod-models/next-16";
import { STAND_INS_DIR, fromApp, inApp, localNames, specifierStrings } from "./shared.ts";
import type { FromStep } from "./shared.ts";
import { readIfThere } from "./inspect.ts";

export const ROUTE_PROPS_DECLARATION = `${STAND_INS_DIR}/route-props.d.ts`;

const HELPERS = ["PageProps", "LayoutProps", "RouteContext"] as const;
type Helper = (typeof HELPERS)[number];
const helper = (name: string): name is Helper => HELPERS.some(key => key === name);
const typeDeclarations = [
  "interface_declaration", "type_alias_declaration", "class_declaration",
  "abstract_class_declaration", "enum_declaration", "internal_module",
];

export interface RoutePropsPlan {
  declaration: string | null;
  pageProps: boolean;
  /** Present if the replacement exposes LayoutProps, even for layouts with no named slots. */
  layoutSlots: Record<string, string[]> | null;
  flagged: Flag[];
}

function typeBinding(node: SgNode): string | undefined {
  if (typeDeclarations.includes(String(node.kind()))) return node.field("name")?.text();
  return undefined;
}

function declarations(nodes: readonly SgNode[]): SgNode[] {
  return nodes.flatMap(node => ["ambient_declaration", "export_statement"].includes(String(node.kind()))
    ? declarations(node.children().filter(child => child.isNamed()))
    : [node]);
}

function sites(file: string, text: string, forceModules: boolean) {
  const root = parse({ path: file, text, language: /\.[cm]?ts$/.test(file) ? "typescript" : "tsx" }).root();
  const top = root.children();
  const typegenReference = (value: string) => /(?:^|\/)\.next\/(?:dev\/)?types(?:\/|$)/.test(value.replaceAll("\\", "/"));
  const stale = [
    ...specifierStrings(root).filter(node => typegenReference(node.text().slice(1, -1))),
    ...top.filter(node => {
      if (node.kind() !== "comment") return false;
      const path = /^\s*\/\/\/\s*<reference\s+path\s*=\s*(["'])(.*?)\1/.exec(node.text())?.[2];
      return path !== undefined && typegenReference(path);
    }),
  ].map(node => ({
    file,
    line: node.range().start.line + 1,
    why: "Next typegen reference: an authored import or reference may still load Next's global declarations. Remove or replace the authored reference before adding app-owned route prop types; no competing declaration was generated.",
  }));
  const local = new Set(declarations(top).map(typeBinding));
  for (const node of top.filter(child => child.kind() === "import_statement")) {
    for (const name of localNames(node)) local.add(name);
    if (node.children().some(child => child.kind() === "import_require_clause"))
      local.add(node.children().find(child => child.kind() === "import_require_clause")
        ?.children().find(child => child.kind() === "identifier")?.text());
  }
  const module = /\.[cm]ts$/.test(file) || (forceModules && !/\.d\.[cm]?ts$/.test(file)) ||
    top.some(node => ["import_statement", "export_statement", "import_alias"].includes(String(node.kind())));
  const explicitGlobals = root.findAll({ rule: { kind: "ambient_declaration" } })
    .filter(node => node.children().some(child => child.kind() === "global"))
    .flatMap(node => declarations(node.children().find(child => child.kind() === "statement_block")?.children() ?? []));
  const globals = (module ? explicitGlobals : [...explicitGlobals, ...declarations(top)]).flatMap(node => {
    const name = typeBinding(node);
    return name && helper(name) ? [{ name, file, line: node.range().start.line + 1 }] : [];
  });
  const uses = root.findAll({ rule: { kind: "generic_type" } }).flatMap(node => {
    const identifier = node.field("name");
    if (!identifier?.is("type_identifier")) return [];
    const name = identifier.text();
    if (!helper(name) || local.has(name)) return [];
    for (let scope = node.parent(); scope && scope.kind() !== "program"; scope = scope.parent()) {
      if (scope.field("type_parameters")?.children().some(child => child.field("name")?.text() === name) ||
        scope.kind() === "statement_block" && declarations(scope.children()).some(child => typeBinding(child) === name))
        return [];
    }
    return [{ name, file, line: identifier.range().start.line + 1 }];
  });
  // The TSX grammar leaves JSDoc types inside comment nodes. See only JSDoc in
  // JS modules here, not text comments or strings quoting the helper names.
  if (/\.[cm]?jsx?$/.test(file)) {
    for (const comment of root.findAll({ rule: { kind: "comment" } })) {
      const doc = comment.text();
      if (!doc.startsWith("/**")) continue;
      for (const match of doc.matchAll(/@[a-zA-Z]+\s*\{[^{\n]*?(?<![\w$.])(PageProps|LayoutProps|RouteContext)\s*</g)) {
        const name = match[1] as Helper;
        if (!local.has(name)) uses.push({ name, file, line: comment.range().start.line + doc.slice(0, match.index).split("\n").length });
      }
    }
  }
  return { uses, globals, stale };
}

// Keep compiler keys in the original Next URL syntax, not Start file-route IDs.
// Next's route discovery unescapes uppercase %5F anywhere in each segment.
function typegenPath(segments: readonly Segment[]) {
  return urlPath(segments.filter(segment => segment.raw !== "()").map(segment => segment.kind === "static"
    ? { ...segment, name: segment.raw.replaceAll("%5F", "_") } : segment)).replaceAll("%5F", "_");
}

function keyParams(route: string) {
  return route.split("/").map(parseSegment).flatMap(segment => {
    // Next's regex group accumulator is an ordinary JS object; this key is
    // not an own group in its typegen output.
    if (segment.name === "__proto__") return [];
    if (segment.kind === "dynamic") return [`${JSON.stringify(segment.name)}: string`];
    if (segment.kind === "catchAll") return [`${JSON.stringify(segment.name)}: string[]`];
    if (segment.kind === "optionalCatchAll") return [`${JSON.stringify(segment.name)}?: string[]`];
    return [];
  });
}

const quotedUnion = (strings: readonly string[]) =>
  strings.map(value => JSON.stringify(value)).join(" | ") || "never";

function paramsMap(name: string, keys: readonly string[]) {
  const lines = keys.map(key => {
    const params = keyParams(key);
    return `  ${JSON.stringify(key)}: ${params.length ? `{ ${params.join("; ")} }` : "Record<never, never>"};`;
  });
  return [`type ${name} = {`, ...lines, "};"].join("\n");
}

/** Resolve a configured root without collapsing a parent hop outside the target. */
function targetRoot(app: NextApp, root: string): string | null {
  if (/^(?:[\\/]|[a-z]:)/i.test(root)) return null;
  const parts: string[] = [];
  for (const part of inApp(app, root).replaceAll("\\", "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.join("/");
}

export function planRouteProps(
  app: NextApp,
  routes: readonly FromStep<AppRouterFile>[],
  sources: readonly string[],
  extraRoots: readonly string[],
  configIssue: string | null,
  forceModules: boolean,
  metadataRoutes: readonly { file: string }[],
): RoutePropsPlan {
  const empty: RoutePropsPlan = { declaration: null, pageProps: false, layoutSlots: null, flagged: [] };
  const uses = [], globals: Array<{ name: Helper; file: string; line?: number; external?: boolean }> = [];
  const roots = extraRoots.map(root => targetRoot(app, root));
  const owned = new Set(sources);
  const config = inApp(app, "tsconfig.json");
  let externalIssue = roots.includes(null);
  for (const file of new Set([...sources, ...roots])) {
    if (file === null) continue;
    if (!/\.[cm]?[jt]sx?$/.test(file) || file === inApp(app, "next-env.d.ts")) continue;
    const external = !owned.has(file) && (app.dir === "." || !file.startsWith(`${app.dir}/`));
    if (/(?:^|\/)(?:node_modules|\.next|\.output)\//.test(file)) {
      const appGenerated = /^(?:\.next|\.output)\//.test(fromApp(app, file)) &&
        (app.dir === "." || file.startsWith(`${app.dir}/`));
      if (external && !appGenerated) externalIssue = true;
      continue;
    }
    const text = readIfThere(file);
    if (text === null) {
      if (external) externalIssue = true;
      continue;
    }
    if (!text.includes(".next") && !HELPERS.some(name => text.includes(name))) continue;
    const found = sites(file, text, forceModules);
    if (external) {
      // Only an explicitly included root can participate in ambient
      // collision checks. Its uses and paths belong to the other package.
      globals.push(...found.globals.map(({ name }) => ({ name, file: config, external: true })));
      externalIssue ||= found.stale.length > 0;
    } else {
      uses.push(...found.uses);
      globals.push(...found.globals);
      empty.flagged.push(...found.stale);
    }
  }
  if (!uses.length || empty.flagged.length) return empty;
  if (externalIssue) {
    empty.flagged.push({ file: config, why: "Next typegen reference: an external TypeScript root could not be read safely or may load old Next declarations. Verify the effective compiler roots before adding app-owned route prop types." });
    return empty;
  }

  const pages = new Set<string>(), layouts = new Map<string, Set<string>>(), handlers = new Set<string>();
  const mixedSegments = new Map<Helper, string>();
  for (const route of routes) {
    const { kind, segments, file } = route;
    const key = typegenPath(segments);
    // Installed Next's public page-key set excludes JS-only pages, including
    // .jsx, even though those files can serve URLs. It does include MD(X).
    if (kind === "page" && /(?:page\.tsx?|\.mdx?)$/.test(file)) pages.add(key);
    if (kind === "layout" && !layouts.has(key)) layouts.set(key, new Set());
    if (kind === "route") handlers.add(key);
    const name = kind === "page" ? "PageProps" : kind === "layout" ? "LayoutProps" : kind === "route" ? "RouteContext" : null;
    // Next can extract param groups from mixed bracket segments in some URL
    // patterns. The migration's route inventory cannot prove their meaning.
    if (name && key.split("/").some(part => {
      if (!/[\[\]]/.test(part)) return false;
      const parsed = parseSegment(part);
      return parsed.kind === "static" || /[\[\]]/.test(parsed.name);
    }))
      mixedSegments.set(name, file);
  }
  // Slots are discovered from the last @folder on a page, handler or default,
  // including the metadata routes Next discovers as app entries. A folder
  // with only a helper module or loading boundary is not a typed slot.
  const slotEntries = routes.filter(route => ["page", "route", "default"].includes(route.kind)).map(route => route.segments);
  for (const { file } of metadataRoutes) {
    if (file.startsWith(`${app.appDir}/`))
      slotEntries.push(fromApp({ dir: app.appDir }, file).split("/").slice(0, -1).map(parseSegment));
  }
  for (const segments of slotEntries) {
    const slot = segments.findLastIndex(segment => segment.kind === "slot" && segment.name !== "children");
    if (slot < 0) continue;
    const parent = segments.slice(0, slot);
    // Typegen looks up the slot's normalized *parent*, before resolving interception markers.
    if (parent.some(segment => segment.kind === "intercept")) continue;
    const key = typegenPath(parent).replace(/\/(?:page|route)$/, "") || "/";
    layouts.get(key)?.add(segments[slot]!.name);
  }

  const active = new Set<Helper>();
  const reportAs = (name: Helper, why: string) =>
    `${name}: Next's generated route type is not replaced because ${why}. Replace the affected annotations with explicit app-owned types using the original route's async params${name === "LayoutProps" ? ", children and named slots" : name === "PageProps" ? " and searchParams" : ""}.`;
  for (const name of HELPERS) {
    const matching = uses.filter(use => use.name === name);
    if (!matching.length) continue;
    const declarations = globals.filter(global => global.name === name);
    if (declarations.length) {
      const { file, line, external } = declarations[0]!;
      empty.flagged.push({ file, ...(line ? { line } : {}), why: reportAs(name, external
        ? "an external TypeScript root selected in tsconfig can already declare this global"
        : "an app-owned global with this name may be loaded by TypeScript, even if its file is excluded from root discovery; the declaration was left untouched") });
      continue;
    }
    const undecidable = configIssue ??
      (app.pageExtensionsUnknown ? "the configured pageExtensions are not statically known" :
        app.pageExtensionsAssumed ? "pageExtensions may be supplied by an unverified Next config wrapper" :
          mixedSegments.has(name) ? `${mixedSegments.get(name)} contains an unsupported mixed bracket segment` :
            name === "RouteContext" && !handlers.size ? "the source has no App Router route handler (Next only declares this helper when one exists)" : null);
    if (undecidable) {
      empty.flagged.push(...matching.map(({ file, line }) => ({ file, line, why: reportAs(name, undecidable) })));
      continue;
    }
    active.add(name);
  }
  if (!active.size) return empty;
  const types: string[] = [];
  const definitions: string[] = [];
  if (active.has("PageProps")) {
    types.push(paramsMap("PageParams", [...pages].sort()));
    definitions.push(`  interface PageProps<Route extends keyof PageParams> {
    params: Promise<PageParams[Route]>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
  }`);
  }
  if (active.has("LayoutProps")) {
    const keys = [...layouts.keys()].sort();
    types.push(paramsMap("LayoutParams", keys));
    types.push(`type LayoutSlots = {\n${keys.map(key =>
      `  ${JSON.stringify(key)}: ${quotedUnion([...layouts.get(key)!].sort())};`).join("\n")}\n};`);
    definitions.push(`  type LayoutProps<Route extends keyof LayoutParams> = {
    params: Promise<LayoutParams[Route]>;
    children: ReactNode;
  } & { [Slot in LayoutSlots[Route]]: ReactNode };`);
  }
  if (active.has("RouteContext")) {
    types.push(paramsMap("HandlerParams", [...handlers].sort()));
    definitions.push(`  interface RouteContext<Route extends keyof HandlerParams> {
    params: Promise<HandlerParams[Route]>;
  }`);
  }
  return {
    ...empty,
    pageProps: active.has("PageProps"),
    layoutSlots: active.has("LayoutProps") ? Object.fromEntries(routes.filter(route => route.kind === "layout")
      .map(route => [route.file, [...layouts.get(typegenPath(route.segments))!].sort()])) : null,
    declaration: [
      "// Next App Router route props retained at migration time. Update these maps if the routes change.",
      active.has("LayoutProps") ? 'import type { ReactNode } from "react";' : "export {};",
      ...types,
      `declare global {\n${definitions.join("\n\n")}\n}`,
      "",
    ].join("\n\n").trimEnd() + "\n",
  };
}
