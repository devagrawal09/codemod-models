// The root layout: its <html>/<body> become the TanStack shell, the rest a composite server component.
import type { SgNode } from "codemod/ast-grep";
import { remove, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";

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
}

export function migrateRoot(layout: SgNode, route: PlannedRoute, facts: SourceFacts, support: (from: string, module: string) => string): RootParts {
  const edits: CommitChange[] = [];
  const html = shellElement(layout, "html");
  const body = shellElement(layout, "body");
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
  // The layout's code once <html> and <body> are unwrapped, without its imports.
  const remaining = layout
    .findAll({ rule: { kind: "import_statement" } })
    .reduce((text, statement) => text.replace(statement.text(), ""), layout.text().replace(html.element.text(), content));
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
    const names = statement.findAll({ rule: { kind: "identifier" } }).map((i) => i.text());
    const wanted = names.filter((n) => used.has(n));
    if (!wanted.length || statement.text().startsWith("import type")) continue;
    copied.push(namedOrDefault(statement, wanted, rebase(source, route)));
    // An import only the <html> and <body> attributes read now belongs to the root route alone.
    const kept = names.filter((n) => !wanted.includes(n) || new RegExp(`\\b${n.replace(/\$/g, "\\$")}\\b`).test(remaining));
    if (!kept.length) edits.push(remove(statement));
    else if (kept.length < names.length && !/\sas\s/.test(statement.text())) edits.push(replace(statement, namedOrDefault(statement, kept, source)));
  }

  const layoutImport = relativeImport(route.routeFile, route.source);
  const named: string[] = [];
  let metadata = "undefined";
  let viewport = "undefined";
  if (facts.metadata === "value") { named.push("metadata"); metadata = "metadata"; }
  if (facts.metadata === "function") { named.push("generateMetadata"); metadata = "await (generateMetadata as (...args: unknown[]) => ReturnType<typeof generateMetadata>)({}, undefined)"; }
  if (facts.viewport === "value") { named.push("viewport"); viewport = "viewport"; }
  if (facts.viewport === "function") { named.push("generateViewport"); viewport = "await (generateViewport as (...args: unknown[]) => ReturnType<typeof generateViewport>)({})"; }
  const returned = [`head: metadataToHead(${metadata}, ${viewport})`];
  const notFound = route.notFound ? `import NotFound from ${JSON.stringify(relativeImport(route.routeFile, route.notFound))};\n` : "";
  const routeText = `import type { ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { CompositeComponent, createCompositeComponent } from "@tanstack/react-start/rsc";
import RootLayout${named.length ? `, { ${named.join(", ")} }` : ""} from ${JSON.stringify(layoutImport)};
${notFound}import { metadataToHead } from ${JSON.stringify(support(route.routeFile, "metadata"))};
${css.map((c) => `import ${c.name} from ${JSON.stringify(`${c.from}?url`)};`).join("\n")}
${copied.join("\n")}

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
      links: [${css.map((c) => `{ rel: "stylesheet", href: ${c.name} }`).join(", ")}${css.length ? ", " : ""}...(head.links ?? [])],
    };
  },
  shellComponent: RootDocument,
  component: RootComponent,
${route.notFound ? "  notFoundComponent: NotFound,\n" : ""}});

function RootDocument({ children }: { children: ReactNode }) {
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

function shellElement(root: SgNode, tag: string): Shell | null {
  const element = root.find({ rule: { kind: "jsx_element", has: { kind: "jsx_opening_element", has: { field: "name", regex: `^${tag}$` } } } });
  if (!element) return null;
  const opening = element.children().find((c) => c.kind() === "jsx_opening_element")!;
  const attributes = opening.children().filter((c) => c.kind() === "jsx_attribute" || c.kind() === "jsx_expression").map((a) => ` ${a.text()}`).join("");
  return { element, attributes };
}

function identifiersIn(text: string): string[] {
  return text.match(/[A-Za-z_$][\w$]*/g) ?? [];
}

/** An import path from the root layout, seen from the root route file. */
function rebase(source: string, route: PlannedRoute): string {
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
  const parts: string[] = [];
  if (defaultName && wanted.includes(defaultName)) parts.push(defaultName);
  const named = wanted.filter((w) => w !== defaultName);
  const head = [parts.join(""), named.length ? `{ ${named.join(", ")} }` : ""].filter(Boolean).join(", ");
  return `import ${head} from ${JSON.stringify(from)};`;
}
