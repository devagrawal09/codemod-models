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

class Imports {
  private named = new Map<string, Set<string>>();
  private defaults: string[] = [];
  add(from: string, ...names: string[]) {
    const set = this.named.get(from) ?? new Set<string>();
    for (const n of names) set.add(n);
    this.named.set(from, set);
  }
  addDefault(name: string, from: string) {
    this.defaults.push(`import ${name} from ${JSON.stringify(from)};`);
  }
  addNamespace(name: string, from: string) {
    this.defaults.push(`import * as ${name} from ${JSON.stringify(from)};`);
  }
  text(): string {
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
    options.push(option === "errorComponent" ? `${option}: ({ error, reset }) => <${name} error={error as Error & { digest?: string }} reset={reset} />,` : `${option}: ${name},`);
  };
  add(route.pending, "Pending", "pendingComponent");
  add(route.error, "RouteError", "errorComponent");
  add(route.notFound, "NotFound", "notFoundComponent");
  return options;
}

/** The props object a Next page or layout function receives, built from route data. */
function nextProps(facts: SourceFacts, route: PlannedRoute, extra: string[] = []): { text: string; usesSearch: boolean } {
  const wanted = facts.component.props;
  const wants = (name: string) => wanted === null || wanted.includes(name);
  const fields: string[] = [];
  let usesSearch = false;
  if (wants("params") && (route.params.length || wanted !== null)) {
    fields.push(`params: Promise.resolve(${paramsExpression(route.params, "data.params")}) as Props["params"]`);
  }
  if (wants("searchParams") && route.kind === "page") {
    fields.push(`searchParams: Promise.resolve(data.search) as Props["searchParams"]`);
    usesSearch = true;
  }
  fields.push(...extra);
  return { text: `{ ${fields.join(", ")} }`, usesSearch };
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
  if (metadata === "undefined" && viewport === "undefined") return { returned: [], option: null };
  imports.add(ctx.support(routeFile, "metadata"), "metadataToHead");
  // Metadata holds URLs and functions, which a server function can't return; its head tags can.
  return {
    returned: [`head: metadataToHead(${metadata}, ${viewport})`],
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
  const props = nextProps(facts, route);
  const call = facts.component.takesProps ? `Page(${props.text})` : "Page()";
  const head = headOptions(facts, props.text, imports, source, ctx, route.routeFile);
  const options = boundaries(route, imports, ctx);
  const searchDeps = props.usesSearch || facts.metadata === "function";
  return `${imports.text()}

type Props = (Parameters<typeof Page> extends [infer P, ...unknown[]] ? P : {}) & Record<string, unknown>;

const loadPage = createServerFn({ method: "GET" })
  .validator((data: { params: Record<string, string>; search: Record<string, unknown> }) => data)
  .handler(async ({ data }) => {
    const page = await ${call};
    return { page: await renderServerComponent(page ?? null)${head.returned.map((r) => `, ${r}`).join("")} };
  });

export const Route = createFileRoute(${JSON.stringify(route.id)})({
${searchDeps ? "  loaderDeps: ({ search }) => ({ search }),\n" : ""}  loader: ({ params${searchDeps ? ", deps" : ""} }) => loadPage({ data: { params: params as Record<string, string>, search: ${searchDeps ? "deps.search as Record<string, unknown>" : "{}"} } }),
${head.option ? `  ${head.option}\n` : ""}${options.map((o) => `  ${o}\n`).join("")}  component: RouteComponent,
});

function RouteComponent() {
  return Route.useLoaderData().page;
}
`;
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
    const props = nextProps(facts, route);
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
  return `${imports.text()}

export const Route = createFileRoute(${JSON.stringify(route.id)})({
${options.map((o) => `  ${o}\n`).join("")}  component: ${component},
});
${body}`;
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
  const guardProps = nextProps(facts, route, ["children: null", ...slotFields]);
  const renderProps = nextProps(facts, route, ["children: props.children", ...slotFields]);
  const head = headOptions(facts, guardProps.text, imports, source, ctx, route.routeFile);
  const options = boundaries(route, imports, ctx);
  const input = `.validator((data: { params: Record<string, string> }) => data)`;
  const guard = facts.guards
    ? `
// Redirects and notFound() thrown while a server component renders are lost, so the layout runs
// once before its children load, where they become real redirects.
const guardLayout = createServerFn({ method: "GET" })
  ${input}
  .handler(async ({ data }) => {
    await Layout(${guardProps.text});
    return null;
  });
`
    : "";
  return `import type { ReactNode } from "react";
${imports.text()}

type Props = (Parameters<typeof Layout> extends [infer P, ...unknown[]] ? P : {}) & Record<string, unknown>;
${guard}
const loadLayout = createServerFn({ method: "GET" })
  ${input}
  .handler(async ({ data }) => ({
    layout: await createCompositeComponent((props: { children?: ReactNode }) => Layout(${renderProps.text})),${head.returned.map((r) => `\n    ${r},`).join("")}
  }));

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
}

function emitHandler(route: PlannedRoute, ctx: EmitContext): string {
  const facts = ctx.facts(route.source);
  if (!facts.handlers.length) throw new Error(`${route.source}: a route handler that exports no HTTP method`);
  const imports = new Imports();
  imports.add("@tanstack/react-router", "createFileRoute");
  const source = relativeImport(route.routeFile, route.source);
  imports.add(source, ...facts.handlers.map((h) => h.method));
  imports.add(ctx.support(route.routeFile, "next/server"), "toNextRequest");
  const usesParams = route.params.length > 0;
  const handlers = facts.handlers.map(({ method, arity }) => {
    const args = arity === 0 ? "" : arity === 1 || (arity === null && !usesParams) ? "toNextRequest(request)" : `toNextRequest(request), { params: Promise.resolve(${paramsExpression(route.params, "params")}) }`;
    const needsParams = args.includes("params");
    // A handler whose parameters the facts can't see (a variable bound elsewhere) is called with both.
    const callee = arity === null ? `(${method} as (...args: unknown[]) => Response | Promise<Response>)` : method;
    return `      ${method}: ({ request${needsParams ? ", params" : ""} }) => ${callee}(${args}),`;
  });
  return `${imports.text()}

export const Route = createFileRoute(${JSON.stringify(route.id)})({
  server: {
    handlers: {
${handlers.join("\n")}
    },
  },
});
`;
}
