import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { solid, type Component } from "@codemod-models/solid-1";
import {
  routeOptionOf,
  tanstackRouter,
  type RouteDefinition,
  type TanstackRouterOptions,
} from "@codemod-models/tanstack-router-1";
import { findNavigations, findRouteReads, languageOf, type RouteRead } from "@codemod-models/tanstack-router-1/adapter";
import { COMPONENT_OPTIONS, PACKAGE, ADAPTER, type ComponentOption, type RouteHook } from "./adapter.ts";

export type { Navigation, NavigationKind, RouteRead } from "@codemod-models/tanstack-router-1/adapter";
export type {
  AddRouteOptions,
  BeforeLoad,
  FileRoute,
  Loader,
  MoveRouteOptions,
  Project,
  RouteComponentText,
  RouteDefinition,
  RouteFileRole,
  RouteOption,
  RouteOptionName,
  RouterAdapter,
  RouterAdapterApi,
  RouterConfig,
  SearchValidator,
  TanstackRouterOptions,
} from "@codemod-models/tanstack-router-1";

export * from "./adapter.ts";

/** A component a route renders, by the option that names it. */
export interface RouteComponent {
  option: ComponentOption;
  /** The option's value: a component's name, or a function written inline. */
  node: SgNode;
  /** The component, as the Solid model reads it; null when the value isn't one it can find. */
  component: Component | null;
}

/** A read of route data with the accessor calls on its result: Solid's hooks hand back signals. */
export interface AccessorRead extends RouteRead {
  /** The calls of the accessor the hook returned (`params()` in `params().postId`), when it is kept in a `const`. */
  accessorCalls: SgNode[];
}

export type TanstackSolidRouterOptions = Omit<TanstackRouterOptions, "adapters">;

/**
 * TanStack Router for Solid: the core model on `@tanstack/solid-router` projects, with Solid's
 * side of the router: `<Link>`, `<Navigate>`, `useNavigate()`, the hooks that read route data
 * (accessors here), and the components routes render (read with the Solid model). Call it inside
 * a step.
 */
export function tanstackSolidRouter(options: TanstackSolidRouterOptions = {}) {
  const core = tanstackRouter({ ...options, adapters: [ADAPTER] });
  const { componentOf } = solid({ checkVersion: false });
  const api = ADAPTER.api;

  /** The Solid components a route definition renders, in the order of `COMPONENT_OPTIONS`. */
  function routeComponents(definition: RouteDefinition): RouteComponent[] {
    return COMPONENT_OPTIONS.flatMap((option) => {
      const node = routeOptionOf(definition, option);
      return node ? [{ option, node, component: componentOf(declared(node)) }] : [];
    });
  }

  /** Reads of route data through hooks, each with the calls of the accessor it returned. */
  function findRouteReadsWithAccessors(node: SgNode, hooks?: readonly RouteHook[]): AccessorRead[] {
    return findRouteReads(node, api, hooks).map((read) => ({ ...read, accessorCalls: accessorCalls(read.node) }));
  }

  return {
    ...core,
    /** The adapter the core model was given. */
    adapter: ADAPTER,
    /** The package the router's API is imported from: `@tanstack/solid-router`. */
    packageName: PACKAGE,
    /** `import { Link, useNavigate } from "@tanstack/solid-router";`, names sorted. */
    importStatement,
    /** `<Link>`, links made with `createLink()`, `<Navigate>`, `navigate()` from `useNavigate()`, `router.navigate()`, `redirect()` and `linkOptions()`. */
    findNavigations: (node: SgNode) => findNavigations(node, api),
    /** Reads of route data through hooks (`useSearch`, `useParams`, `useLoaderData`...), with the accessor calls on each result. */
    findRouteReads: findRouteReadsWithAccessors,
    findSearchReads: (node: SgNode): AccessorRead[] => findRouteReadsWithAccessors(node, [api.searchHook as RouteHook]),
    findParamReads: (node: SgNode): AccessorRead[] => findRouteReadsWithAccessors(node, [api.paramsHook as RouteHook]),
    routeComponents,
  };
}

/** The declaration a component option names, or the value itself when it is written inline. */
function declared(node: SgNode): SgNode {
  if (node.kind() !== "identifier") return node;
  try {
    return symbols(languageOf(node.getRoot().filename())).definition.get(node)?.[0]?.node ?? node;
  } catch {
    return node;
  }
}

/** The calls of the accessor a hook call returned, when the result is kept in a `const`: `params()` for `const params = useParams()`. */
function accessorCalls(hookCall: SgNode): SgNode[] {
  const declarator = hookCall.parent();
  const name = declarator?.kind() === "variable_declarator" ? declarator.field("name") : null;
  if (!name || name.kind() !== "identifier") return [];
  let uses: SgNode[];
  try {
    uses = (symbols(languageOf(name.getRoot().filename())).references.get(name) ?? []).map((edge) => edge.node);
  } catch {
    return [];
  }
  return uses.flatMap((use) => {
    const call = use.parent();
    return call?.kind() === "call_expression" && call.field("function")?.range().start.index === use.range().start.index ? [call] : [];
  });
}

/** An import of the router's exports, as a statement: names sorted, a name may carry `as` or `type`. */
export function importStatement(names: readonly string[]): string {
  return `import { ${[...new Set(names)].sort().join(", ")} } from "${PACKAGE}";`;
}

export type TanstackSolidRouter = ReturnType<typeof tanstackSolidRouter>;
