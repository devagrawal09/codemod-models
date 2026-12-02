// Source text of each generated TanStack route file. Pure: takes the plan entry and the
// facts read from the Next.js files it wraps.
import type { SourceFacts } from "./facts.ts";
import { paramsExpression, type PlannedRoute } from "./plan.ts";

export interface EmitContext {
  /** Facts for every source file the route uses (page, layout, loading, error, not-found). */
  facts: (file: string) => SourceFacts;
  /** Import specifier of a generated support module from `fromFile`: `support(from, "metadata")`. */
  support: (fromFile: string, module: string) => string;
  /** Parallel-route slots next to a layout (`@modal` folders), by name. */
  slots: (layoutFile: string) => string[];
  /** The route's image metadata files (opengraph-image.tsx), as metadataToHead()'s third argument. */
  fileImages?: string;
}

export function emitRoute(route: PlannedRoute, ctx: EmitContext): string {
  switch (route.kind) {
    case "page":
      return ctx.facts(route.source).client ? emitClientPage(route, ctx) : emitServerPage(route, ctx);
    case "layout":
      return ctx.facts(route.source).client ? emitClientLayout(route, ctx) : emitServerLayout(route, ctx);
    case "handler":
      return emitHandler(route, ctx);
    case "root":
      throw new Error("the root route is emitted by emitRoot");
  }
}

/** Import path from one app file to another, without the extension. */
export function relativeImport(fromFile: string, toFile: string): string {
  const from = fromFile.split("/").slice(0, -1);
  const to = toFile.replace(/\.(tsx?|jsx?|mjs)$/, "").split("/");
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  const up = from.length - i;
  const rest = to.slice(i).join("/");
  return up === 0 ? `./${rest}` : `${"../".repeat(up)}${rest}`;
}

/** Adds a support module's import to a route file when its text uses it. */
interface Use {
  syncable(): string;
  settle(): string;
}

const using = (imports: Imports, ctx: EmitContext, route: PlannedRoute): Use => ({
  syncable() {
    imports.addWhenUsed(ctx.support(route.routeFile, "next/syncable"), "syncable");
    return "syncable";
  },
  settle() {
    imports.addWhenUsed(ctx.support(route.routeFile, "settle"), "settle");
    return "settle";
  },
});

class Imports {
  private named = new Map<string, Set<string>>();
  private defaults: string[] = [];
  // Helpers a draft of the text asked for, imported only if the final text still calls them.
  private optional = new Map<string, string>();
  add(from: string, ...names: string[]) {
    const set = this.named.get(from) ?? new Set<string>();
    for (const n of names) set.add(n);
    this.named.set(from, set);
  }
  addWhenUsed(from: string, name: string) {
    this.optional.set(name, from);
  }
  addDefault(name: string, from: string) {
    this.defaults.push(`import ${name} from ${JSON.stringify(from)};`);
  }
  addNamespace(name: string, from: string) {
    this.defaults.push(`import * as ${name} from ${JSON.stringify(from)};`);
  }
  /** The import lines for a file whose remaining text is `body`. */
  text(body = ""): string {
    for (const [name, from] of this.optional) if (new RegExp(`\\b${name}\\(`).test(body)) this.add(from, name);
    const named = [...this.named].map(([from, names]) => `import { ${[...names].sort().join(", ")} } from ${JSON.stringify(from)};`);
    return [...named, ...this.defaults].join("\n");
  }
}

/** Boundary components (loading, error, not-found) and their route options. */
function boundaries(route: PlannedRoute, imports: Imports, ctx: EmitContext): string[] {
  const options: string[] = [];
  const add = (file: string | null, name: string, option: string) => {
    if (!file) return;
    // TanStack renders boundaries on the client too; an async (server) component can't be one.
    if (ctx.facts(file).component.async) {
      options.push(`// ${option}: ${relativeImport(route.routeFile, file)} is an async server component, which TanStack can't render as a boundary.`);
      return;
    }
    imports.addDefault(name, relativeImport(route.routeFile, file));
    // A Next.js error.tsx takes { error, reset }; TanStack passes { error, reset, info }.
    options.push(option === "errorComponent" ? `${option}: ({ error, reset }) => <${name} {...{ error: error as Error & { digest?: string }, reset }} />,` : `${option}: ${name},`);
  };
  add(route.pending, "Pending", "pendingComponent");
  add(route.error, "RouteError", "errorComponent");
  add(route.notFound, "NotFound", "notFoundComponent");
  return options;
}

/** The props object a Next page or layout function receives, built from route data. */
/** Emitted code awaits a component only when it may return a promise; awaiting a plain value fails lint. */
function mayBeAsync(facts: SourceFacts): boolean {
  return facts.component.async || facts.component.kind === "reexport";
}

/**
 * The `Props` alias, for code that refers to it. It names the module's type, not the imported
 * component: a type that reads the import keeps it in the client bundle once the server function
 * handlers are gone, and with it the server code the component imports.
 */
function propsAlias(source: string, code: string): string {
  return /\bProps\b/.test(code) ? `\ntype Props = (Parameters<typeof import(${JSON.stringify(source)})["default"]> extends [infer P, ...unknown[]] ? P : {}) & Record<string, unknown>;\n` : "";
}

/** A server function handler's parameter list, naming `data` only when the body reads it. */
function handlerArgs(code: string): string {
  return /\bdata\b/.test(code) ? "{ data }" : "";
}

/**
 * The props a page or layout gets. params and searchParams are promises that can also be read
 * synchronously (support/next/syncable.ts), as in Next.js 15, so pages written for Next.js 14 keep working.
 */
function nextProps(facts: SourceFacts, route: PlannedRoute, use: Use, extra: string[] = []): { text: string; usesSearch: boolean } {
  const wanted = facts.component.props;
  const wants = (name: string) => wanted === null || wanted.includes(name);
  const fields: string[] = [];
  let usesSearch = false;
  if (wants("params") && (route.params.length || wanted !== null)) {
    fields.push(`params: ${use.syncable()}(${paramsExpression(route.params, "data.params")}) as Props["params"]`);
  }
  if (wants("searchParams") && route.kind === "page") {
    fields.push(`searchParams: ${use.syncable()}(data.search) as Props["searchParams"]`);
    usesSearch = true;
  }
  fields.push(...extra);
  // Props the component's type doesn't declare fail TypeScript's excess-property check unless cast.
  const text = `{ ${fields.join(", ")} }`;
  return { text: wanted === null && fields.length ? `(${text} as Props)` : text, usesSearch };
}

function headOptions(facts: SourceFacts, propsText: string, imports: Imports, sourceImport: string, ctx: EmitContext, routeFile: string): { returned: string[]; option: string | null } {
  let metadata = "undefined";
  let viewport = "undefined";
  if (facts.metadata === "value") {
    imports.add(sourceImport, "metadata");
    metadata = "metadata";
  } else if (facts.metadata === "function") {
    imports.add(sourceImport, "generateMetadata");
    metadata = `await (generateMetadata as (...args: unknown[]) => ReturnType<typeof generateMetadata>)(${propsText}, undefined)`;
  }
  if (facts.viewport === "value") {
    imports.add(sourceImport, "viewport");
    viewport = "viewport";
  } else if (facts.viewport === "function") {
    imports.add(sourceImport, "generateViewport");
    viewport = `await (generateViewport as (...args: unknown[]) => ReturnType<typeof generateViewport>)(${propsText})`;
  }
  if (metadata === "undefined" && viewport === "undefined" && !ctx.fileImages) return { returned: [], option: null };
  imports.add(ctx.support(routeFile, "metadata"), "metadataToHead");
  // Metadata holds URLs and functions, which a server function can't return; its head tags can.
  return {
    returned: [`head: metadataToHead(${metadata}, ${viewport}${ctx.fileImages ? `, ${ctx.fileImages}` : ""})`],
    option: `head: ({ loaderData }) => loaderData?.head ?? {},`,
  };
}

function emitServerPage(route: PlannedRoute, ctx: EmitContext): string {
  const facts = ctx.facts(route.source);
  const imports = new Imports();
  const source = relativeImport(route.routeFile, route.source);
  imports.add("@tanstack/react-router", "createFileRoute");
  imports.add("@tanstack/react-start", "createServerFn");
  imports.add("@tanstack/react-start/rsc", "renderServerComponent");
  imports.addDefault("Page", source);
  const props = nextProps(facts, route, using(imports, ctx, route));
  // A synchronous page renders as an element: hooks it calls (next-intl's useTranslations, React's use)
  // need React to be rendering it. An async page is awaited here, so notFound() and redirect() reach the loader.
  // One that never returns a value (it only calls notFound()) is called here too, so its throw reaches the loader.
  const called = mayBeAsync(facts) || facts.component.returnsNothing;
  const call = called
    ? `${using(imports, ctx, route).settle()}(${facts.component.takesProps ? `Page(${props.text})` : "Page()"})`
    : facts.component.takesProps ? `<Page {...${props.text}} />` : "<Page />";
  const head = headOptions(facts, props.text, imports, source, ctx, route.routeFile);
  const options = boundaries(route, imports, ctx);
  const searchDeps = props.usesSearch || facts.metadata === "function";
  const handlerBody = `
    const page = ${called ? "await " : ""}${call};
    return { page: await renderServerComponent(page ?? null)${head.returned.map((r) => `, ${r}`).join("")} };
  `;
  const body = `
${propsAlias(source, handlerBody)}
const loadPage = createServerFn({ method: "GET" })
  .validator((data: { params: Record<string, string>; search: Record<string, unknown> }) => data)
  .handler(async (${handlerArgs(handlerBody)}) => {${handlerBody}});

export const Route = createFileRoute(${JSON.stringify(route.id)})({
${searchDeps ? "  loaderDeps: ({ search }) => ({ search }),\n" : ""}  loader: ({ params${searchDeps ? ", deps" : ""} }) => loadPage({ data: { params: params as Record<string, string>, search: ${searchDeps ? "deps.search as Record<string, unknown>" : "{}"} } }),
${head.option ? `  ${head.option}\n` : ""}${options.map((o) => `  ${o}\n`).join("")}  component: RouteComponent,
});

function RouteComponent() {
  return Route.useLoaderData().page;
}
`;
  return imports.text(body) + body;
}

function emitClientPage(route: PlannedRoute, ctx: EmitContext): string {
  const facts = ctx.facts(route.source);
  const imports = new Imports();
  imports.add("@tanstack/react-router", "createFileRoute");
  imports.addDefault("Page", relativeImport(route.routeFile, route.source));
  const options = boundaries(route, imports, ctx);
  let component = "Page";
  let body = "";
  if (facts.component.takesProps) {
    imports.add("react", "useMemo");
    const props = nextProps(facts, route, using(imports, ctx, route));
    component = "RouteComponent";
    body = `
type Props = (Parameters<typeof Page> extends [infer P, ...unknown[]] ? P : {}) & Record<string, unknown>;

function RouteComponent() {
  const params = Route.useParams() as Record<string, string>;
  const search = Route.useSearch() as Record<string, unknown>;
  const props = useMemo(() => {
    const data = { params, search };
    return ${props.text};
  }, [params, search]);
  return <Page {...(props as Props)} />;
}
`;
  }
  const text = `

export const Route = createFileRoute(${JSON.stringify(route.id)})({
${options.map((o) => `  ${o}\n`).join("")}  component: ${component},
});
${body}`;
  return imports.text(text) + text;
}

function emitClientLayout(route: PlannedRoute, ctx: EmitContext): string {
  const imports = new Imports();
  imports.add("@tanstack/react-router", "createFileRoute", "Outlet");
  imports.addDefault("Layout", relativeImport(route.routeFile, route.source));
  const options = boundaries(route, imports, ctx);
  return `${imports.text()}

export const Route = createFileRoute(${JSON.stringify(route.id)})({
${options.map((o) => `  ${o}\n`).join("")}  component: () => (
    <Layout>
      <Outlet />
    </Layout>
  ),
});
`;
}

function emitServerLayout(route: PlannedRoute, ctx: EmitContext): string {
  const facts = ctx.facts(route.source);
  const imports = new Imports();
  const source = relativeImport(route.routeFile, route.source);
  imports.add("@tanstack/react-router", "createFileRoute", "Outlet");
  imports.add("@tanstack/react-start", "createServerFn");
  imports.add("@tanstack/react-start/rsc", "CompositeComponent", "createCompositeComponent");
  imports.addDefault("Layout", source);
  // Slots other than children (parallel routes) are rendered by the route component, not the layout.
  // Other props (a layout's own options) get nothing, as in Next.js.
  const slots = (facts.component.props ?? []).filter((p) => ctx.slots(route.source).includes(p));
  const slotFields = slots.map((s) => `${s}: null`);
  const guardProps = nextProps(facts, route, using(imports, ctx, route), ["children: null", ...slotFields]);
  const renderProps = nextProps(facts, route, using(imports, ctx, route), ["children: props.children", ...slotFields]);
  const head = headOptions(facts, guardProps.text, imports, source, ctx, route.routeFile);
  const options = boundaries(route, imports, ctx);
  const input = `.validator((data: { params: Record<string, string> }) => data)`;
  const guardBody = facts.guards
    ? `
    await ${using(imports, ctx, route).settle()}(Layout(${guardProps.text}));
    return null;
  `
    : "";
  const guard = facts.guards
    ? `
// Redirects and notFound() thrown while a server component renders are lost, so the layout runs
// once before its children load, where they become real redirects.
const guardLayout = createServerFn({ method: "GET" })
  ${input}
  .handler(async (${handlerArgs(guardBody)}) => {${guardBody}});
`
    : "";
  const loadBody = `({
    layout: await createCompositeComponent((props: { children?: ReactNode }) => Layout(${renderProps.text})),${head.returned.map((r) => `\n    ${r},`).join("")}
  })`;
  const body = `
${propsAlias(source, guard + loadBody)}${guard}
const loadLayout = createServerFn({ method: "GET" })
  ${input}
  .handler(async (${handlerArgs(loadBody)}) => ${loadBody});

export const Route = createFileRoute(${JSON.stringify(route.id)})({
${facts.guards ? `  beforeLoad: ({ params }) => guardLayout({ data: { params: params as Record<string, string> } }),\n` : ""}  loader: ({ params }) => loadLayout({ data: { params: params as Record<string, string> } }),
  // Like a Next.js layout, it keeps its rendered tree across navigations; router.invalidate() reloads it.
  staleTime: Infinity,
${head.option ? `  ${head.option}\n` : ""}${options.map((o) => `  ${o}\n`).join("")}  component: RouteComponent,
});

function RouteComponent() {
  return (
    <CompositeComponent src={Route.useLoaderData().layout}>
      <Outlet />
    </CompositeComponent>
  );
}
`;
  return `import type { ReactNode } from "react";
${imports.text(body)}${body}`;
}

function emitHandler(route: PlannedRoute, ctx: EmitContext): string {
  const facts = ctx.facts(route.source);
  if (!facts.handlers.length) throw new Error(`${route.source}: a route handler that exports no HTTP method`);
  const imports = new Imports();
  imports.add("@tanstack/react-router", "createFileRoute");
  const source = relativeImport(route.routeFile, route.source);
  imports.add(source, ...facts.handlers.map((h) => h.method));
  const usesParams = route.params.length > 0;
  const handlers = facts.handlers.map(({ method, arity }) => {
    const args = arity === 0 ? "" : arity === 1 || (arity === null && !usesParams) ? "toNextRequest(request)" : `toNextRequest(request), { params: ${using(imports, ctx, route).syncable()}(${paramsExpression(route.params, "params")}) }`;
    const needsParams = args.includes("params");
    // A handler whose parameters the facts can't see (a variable bound elsewhere) is called with both.
    const callee = arity === null ? `(${method} as (...args: unknown[]) => Response | Promise<Response>)` : method;
    const fields = [args.includes("request") ? "request" : "", needsParams ? "params" : ""].filter(Boolean);
    return `      ${method}: (${fields.length ? `{ ${fields.join(", ")} }` : ""}) => ${callee}(${args}),`;
  });
  if (handlers.some((h) => h.includes("toNextRequest("))) imports.add(ctx.support(route.routeFile, "next/server"), "toNextRequest");
  const body = `

export const Route = createFileRoute(${JSON.stringify(route.id)})({
  server: {
    handlers: {
${handlers.join("\n")}
    },
  },
});
`;
  return imports.text(body) + body;
}
