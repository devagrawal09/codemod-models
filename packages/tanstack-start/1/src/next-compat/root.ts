// The root layout: its <html>/<body> become the TanStack shell, the rest a composite server component.
import type { SgNode } from "codemod/ast-grep";
import { remove, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";

import { MODULE_MAP, mappedSpecifier } from "./code.ts";
import { relativeImport } from "./emit.ts";
import type { SourceFacts } from "./facts.ts";
import type { PlannedRoute } from "./plan.ts";

export interface RootParts {
  /** Edits to the root layout: <html> and <body> unwrapped, global CSS imports moved out. */
  edits: CommitChange[];
  routeText: string;
}

interface Shell {
  element: SgNode;
  attributes: string;
  /** Attributes that read values the layout computes as it renders, which the document can't read. */
  dropped: string[];
}

/** next/font's stylesheet for the root route: fonts.css relative to the route file, and the Google Fonts URL. */
export interface RootFonts {
  css: string;
  google: string | null;
}

export function migrateRoot(layout: SgNode, route: PlannedRoute, facts: SourceFacts, support: (from: string, module: string) => string, fonts?: RootFonts, fileImages?: string): RootParts {
  const edits: CommitChange[] = [];
  // Names the layout declares as it renders (`const styles = { ... }`), except the route params the
  // document reads from the matched route.
  const params = new Set(route.params.map((p) => p.name));
  const renderLocals = new Set(
    layout
      .findAll({ rule: { kind: "variable_declarator", inside: { kind: "statement_block", stopBy: "end" } } })
      .flatMap((d) => identifiersIn(d.field("name")?.text() ?? ""))
      .filter((name) => !params.has(name)),
  );
  const html = shellElement(layout, "html", renderLocals);
  const body = shellElement(layout, "body", renderLocals);
  if (!html || !body) throw new Error(`${route.source}: the root layout renders no <html> and <body>`);
  // One edit: <html> becomes a fragment of its children, with <body> unwrapped the same way and any
  // <head> dropped (TanStack's head option and <HeadContent /> render it).
  const innerOf = (element: SgNode) =>
    element.children().filter((c) => c.kind() !== "jsx_opening_element" && c.kind() !== "jsx_closing_element").map((c) => c.text()).join("");
  let content = innerOf(html.element).replace(body.element.text(), `<>${innerOf(body.element)}</>`);
  for (const head of html.element.findAll({ rule: { kind: "jsx_element", has: { kind: "jsx_opening_element", has: { field: "name", regex: "^head$" } } } })) {
    content = content.replace(head.text(), "");
  }
  edits.push(replace(html.element, `<>${content}</>`));

  const used = new Set([...identifiersIn(html.attributes), ...identifiersIn(body.attributes)]);
  // Module-level declarations the attributes read (`const geist = Geist({ ... })`) go with them,
  // and so does whatever those read in turn.
  const declarations = topLevelDeclarations(layout);
  const copiedDeclarations: string[] = [];
  for (let grew = true; grew; ) {
    grew = false;
    for (const declaration of declarations) {
      if (copiedDeclarations.includes(declaration.text) || !declaration.names.some((n) => used.has(n))) continue;
      copiedDeclarations.push(declaration.text);
      for (const name of identifiersIn(declaration.text)) used.add(name);
      grew = true;
    }
  }
  const declarationOrder = declarations.map((d) => d.text).filter((t) => copiedDeclarations.includes(t));
  // The layout's code once <html> and <body> are unwrapped. A copied declaration nothing else in the
  // layout reads now belongs to the root route alone.
  let rest = layout.text().replace(html.element.text(), content);
  const movable = declarations.filter((d) => copiedDeclarations.includes(d.text) && !d.exported);
  const without = movable.reduce((text, d) => text.replace(d.text, ""), rest);
  for (const declaration of movable) {
    if (declaration.names.some((n) => new RegExp(`\\b${n.replace(/\$/g, "\\$")}\\b`).test(without))) continue;
    edits.push(remove(declaration.node));
    rest = rest.replace(declaration.text, "");
  }
  // ... without its imports.
  const remaining = layout.findAll({ rule: { kind: "import_statement" } }).reduce((text, statement) => text.replace(statement.text(), ""), rest);
  const copied: string[] = [];
  const css: { name: string; from: string }[] = [];
  for (const statement of layout.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source")?.text().slice(1, -1) ?? "";
    const clause = statement.children().find((c) => c.kind() === "import_clause");
    if (!clause && /\.(css|scss|sass|less)$/.test(source)) {
      css.push({ name: `css${css.length}`, from: rebase(source, route) });
      edits.push(remove(statement));
      continue;
    }
    const names = localNames(statement);
    const wanted = names.filter((n) => used.has(n));
    if (!wanted.length || statement.text().startsWith("import type")) continue;
    copied.push(namedOrDefault(statement, wanted, rebase(source, route)));
    // An import only the <html> and <body> attributes read now belongs to the root route alone.
    const kept = names.filter((n) => !wanted.includes(n) || new RegExp(`\\b${n.replace(/\$/g, "\\$")}\\b`).test(remaining));
    if (!kept.length) edits.push(remove(statement));
    else if (kept.length < names.length) edits.push(replace(statement, namedOrDefault(statement, kept, source)));
  }

  const layoutImport = relativeImport(route.routeFile, route.source);
  const named: string[] = [];
  let metadata = "undefined";
  let viewport = "undefined";
  if (facts.metadata === "value") { named.push("metadata"); metadata = "metadata"; }
  if (facts.metadata === "function") { named.push("generateMetadata"); metadata = "await (generateMetadata as (...args: unknown[]) => ReturnType<typeof generateMetadata>)({}, undefined)"; }
  if (facts.viewport === "value") { named.push("viewport"); viewport = "viewport"; }
  if (facts.viewport === "function") { named.push("generateViewport"); viewport = "await (generateViewport as (...args: unknown[]) => ReturnType<typeof generateViewport>)({})"; }
  if (route.nestedRoot) return { edits, routeText: nestedRootText(route, html, body, { css, fonts, copied, declarationOrder }) };
  const returned = [`head: metadataToHead(${metadata}, ${viewport}${fileImages ? `, ${fileImages}` : ""})`];
  const notFound = route.notFound ? `import NotFound from ${JSON.stringify(relativeImport(route.routeFile, route.notFound))};\n` : "";
  const routeText = `import type { ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { CompositeComponent, createCompositeComponent } from "@tanstack/react-start/rsc";
import RootLayout${named.length ? `, { ${named.join(", ")} }` : ""} from ${JSON.stringify(layoutImport)};
${notFound}import { metadataToHead } from ${JSON.stringify(support(route.routeFile, "metadata"))};
${css.map((c) => `import ${c.name} from ${JSON.stringify(`${c.from}?url`)};`).join("\n")}
${fonts ? `import nextFonts from ${JSON.stringify(`${fonts.css}?url`)};\n` : ""}${copied.join("\n")}
${declarationOrder.length ? `\n${declarationOrder.join("\n\n")}\n` : ""}
const loadRoot = createServerFn({ method: "GET" }).handler(async () => ({
  layout: await createCompositeComponent((props: { children?: ReactNode }) => RootLayout({ children: props.children })),${returned.map((r) => `\n  ${r},`).join("")}
}));

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: () => loadRoot(),
  staleTime: Infinity,
  head: ({ loaderData }) => {
    const head = loaderData?.head ?? { meta: [], links: [] };
    return {
      ...head,
      meta: [{ charSet: "utf-8" }, { name: "viewport", content: "width=device-width, initial-scale=1" }, ...(head.meta ?? [])],
      links: [${[...css.map((c) => `{ rel: "stylesheet", href: ${c.name} }`), ...fontLinks(fonts)].map((l) => `${l}, `).join("")}...(head.links ?? [])],
    };
  },
  shellComponent: RootDocument,
  component: RootComponent,
${route.notFound ? "  notFoundComponent: NotFound,\n" : ""}});

${droppedNote(html, body)}function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html${html.attributes}>
      <head>
        <HeadContent />
      </head>
      <body${body.attributes}>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return (
    <CompositeComponent src={Route.useLoaderData().layout}>
      <Outlet />
    </CompositeComponent>
  );
}
`;
  return { edits, routeText };
}

/**
 * The root route when Next.js's root layout sits under a segment (`app/[locale]/layout.tsx`): the
 * layout stays a layout route, and the root renders the document with its <html> and <body>
 * attributes. Route params they read (`lang={locale}`) come from the matched route's params.
 */
function nestedRootText(
  route: PlannedRoute,
  html: Shell,
  body: Shell,
  { css, fonts, copied, declarationOrder }: { css: { name: string; from: string }[]; fonts?: RootFonts; copied: string[]; declarationOrder: string[] },
): string {
  const read = new Set([...identifiersIn(html.attributes), ...identifiersIn(body.attributes)]);
  const params = route.params.map((p) => p.name).filter((name) => read.has(name) && /^[A-Za-z_$][\w$]*$/.test(name));
  const links = [...css.map((c) => `{ rel: "stylesheet", href: ${c.name} }`), ...fontLinks(fonts)];
  return `import type { ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts${params.length ? ", useParams" : ""} } from "@tanstack/react-router";
${css.map((c) => `import ${c.name} from ${JSON.stringify(`${c.from}?url`)};`).join("\n")}
${fonts ? `import nextFonts from ${JSON.stringify(`${fonts.css}?url`)};\n` : ""}${copied.join("\n")}
${declarationOrder.length ? `\n${declarationOrder.join("\n\n")}\n` : ""}
// Next.js's root layout is ${route.source}; it renders under this route, without <html> and <body>.
export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [{ charSet: "utf-8" }, { name: "viewport", content: "width=device-width, initial-scale=1" }],
    links: [${links.join(", ")}],
  }),
  shellComponent: RootDocument,
  component: () => <Outlet />,
});

${droppedNote(html, body)}function RootDocument({ children }: { children: ReactNode }) {
${params.length ? `  const { ${params.join(", ")} } = useParams({ strict: false }) as Record<string, string>;\n` : ""}  return (
    <html${html.attributes}>
      <head>
        <HeadContent />
      </head>
      <body${body.attributes}>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
`;
}

function fontLinks(fonts: RootFonts | undefined): string[] {
  if (!fonts) return [];
  const google = fonts.google
    ? [`{ rel: "preconnect", href: "https://fonts.googleapis.com" }`, `{ rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" }`, `{ rel: "stylesheet", href: ${JSON.stringify(fonts.google)} }`]
    : [];
  return [...google, `{ rel: "stylesheet", href: nextFonts }`];
}

interface Declaration {
  node: SgNode;
  names: string[];
  text: string;
  exported: boolean;
}

/** The module's own variable, function and class declarations (exported or not), with the names each declares. */
function topLevelDeclarations(root: SgNode): Declaration[] {
  const out: Declaration[] = [];
  for (const child of root.children()) {
    const exported = child.kind() === "export_statement";
    const node = exported ? child.field("declaration") : child;
    if (!node || child.text().startsWith("export default")) continue;
    if (node.kind() === "lexical_declaration" || node.kind() === "variable_declaration") {
      const names = node.findAll({ rule: { kind: "variable_declarator" } }).map((d) => d.field("name")?.text() ?? "");
      out.push({ node: child, names, text: node.text(), exported });
    } else if (node.kind() === "function_declaration" || node.kind() === "class_declaration") {
      out.push({ node: child, names: [node.field("name")?.text() ?? ""], text: node.text(), exported });
    }
  }
  return out;
}

/** The names an import statement binds in the module. */
function localNames(statement: SgNode): string[] {
  const clause = statement.children().find((c) => c.kind() === "import_clause");
  if (!clause) return [];
  const names = clause.children().filter((c) => c.kind() === "identifier").map((c) => c.text());
  const namespace = clause.find({ rule: { kind: "namespace_import" } })?.find({ rule: { kind: "identifier" } })?.text();
  if (namespace) names.push(namespace);
  for (const specifier of clause.findAll({ rule: { kind: "import_specifier" } })) names.push((specifier.field("alias") ?? specifier.field("name"))!.text());
  return names;
}

function shellElement(root: SgNode, tag: string, renderLocals: Set<string>): Shell | null {
  const element = root.find({ rule: { kind: "jsx_element", has: { kind: "jsx_opening_element", has: { field: "name", regex: `^${tag}$` } } } });
  if (!element) return null;
  const opening = element.children().find((c) => c.kind() === "jsx_opening_element")!;
  const kept: string[] = [];
  const dropped: string[] = [];
  for (const attribute of opening.children().filter((c) => c.kind() === "jsx_attribute" || c.kind() === "jsx_expression")) {
    const value = attribute.kind() === "jsx_attribute" ? attribute.children().find((c) => c.kind() === "jsx_expression")?.text() ?? "" : attribute.text();
    (identifiersIn(value).some((name) => renderLocals.has(name)) ? dropped : kept).push(attribute.text());
  }
  return { element, attributes: kept.map((a) => ` ${a}`).join(""), dropped };
}

/** A comment over the document naming the <html>/<body> attributes left with the layout. */
function droppedNote(html: Shell, body: Shell): string {
  const dropped = [...html.dropped.map((a) => `<html ${a}>`), ...body.dropped.map((a) => `<body ${a}>`)];
  return dropped.length ? `// Not carried over: ${dropped.join(", ")}. The layout computes these as it renders, so the document can't read them.\n` : "";
}

function identifiersIn(text: string): string[] {
  return text.match(/[A-Za-z_$][\w$]*/g) ?? [];
}

/** An import path from the root layout, seen from the root route file; Next.js modules go to their stand-ins. */
function rebase(source: string, route: PlannedRoute): string {
  if (MODULE_MAP[source]) return mappedSpecifier(route.routeFile, source, route.routeFile.replace(/\/routes\/.*$/, "/start"))!;
  if (!source.startsWith(".")) return source;
  const dir = route.source.split("/").slice(0, -1);
  for (const part of source.split("/")) {
    if (part === ".") continue;
    if (part === "..") dir.pop();
    else dir.push(part);
  }
  return relativeImport(route.routeFile, dir.join("/"));
}

function namedOrDefault(statement: SgNode, wanted: string[], from: string): string {
  const clause = statement.children().find((c) => c.kind() === "import_clause");
  const defaultName = clause?.children().find((c) => c.kind() === "identifier")?.text();
  const namespace = clause?.find({ rule: { kind: "namespace_import" } })?.find({ rule: { kind: "identifier" } })?.text();
  const parts: string[] = [];
  if (defaultName && wanted.includes(defaultName)) parts.push(defaultName);
  if (namespace && wanted.includes(namespace)) parts.push(`* as ${namespace}`);
  const named = (clause?.findAll({ rule: { kind: "import_specifier" } }) ?? []).flatMap((specifier) => {
    const name = specifier.field("name")!.text();
    const alias = specifier.field("alias")?.text();
    return wanted.includes(alias ?? name) ? [alias ? `${name} as ${alias}` : name] : [];
  });
  if (named.length) parts.push(`{ ${named.join(", ")} }`);
  return `import ${parts.join(", ")} from ${JSON.stringify(from)};`;
}
