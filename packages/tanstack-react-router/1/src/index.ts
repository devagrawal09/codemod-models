import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { react, type Component } from "@codemod-models/react-19";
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
  /** The component, as the React model reads it; null when the value isn't one it can find (a `lazy()` call, an imported value it can't resolve). */
  component: Component | null;
}

export type TanstackReactRouterOptions = Omit<TanstackRouterOptions, "adapters">;

/**
 * TanStack Router for React: the core model on `@tanstack/react-router` projects, with React's
 * side of the router: `<Link>`, `<Navigate>`, `useNavigate()`, the hooks that read route data,
 * and the components routes render (read with the React model). Call it inside a step.
 */
export function tanstackReactRouter(options: TanstackReactRouterOptions = {}) {
  const core = tanstackRouter({ ...options, adapters: [ADAPTER] });
  const { componentOf } = react({ checkVersion: false });
  const api = ADAPTER.api;

  /** The React components a route definition renders, in the order of `COMPONENT_OPTIONS`. */
  function routeComponents(definition: RouteDefinition): RouteComponent[] {
    return COMPONENT_OPTIONS.flatMap((option) => {
      const node = routeOptionOf(definition, option);
      return node ? [{ option, node, component: componentOf(declared(node)) }] : [];
    });
  }

  return {
    ...core,
    /** The adapter the core model was given. */
    adapter: ADAPTER,
    /** The package the router's API is imported from: `@tanstack/react-router`. */
    packageName: PACKAGE,
    /** `import { Link, useNavigate } from "@tanstack/react-router";`, names sorted. */
    importStatement,
    /** `<Link>`, links made with `createLink()`, `<Navigate>`, `navigate()` from `useNavigate()`, `router.navigate()`, `redirect()` and `linkOptions()`. */
    findNavigations: (node: SgNode) => findNavigations(node, api),
    /** Reads of route data through hooks (`useSearch`, `useParams`, `useLoaderData`...): `useX({ from })`, `Route.useX()` and `getRouteApi(id).useX()`. */
    findRouteReads: (node: SgNode, hooks?: readonly RouteHook[]): RouteRead[] => findRouteReads(node, api, hooks),
    /** Reads of search params: `useSearch()`, `Route.useSearch()`, `getRouteApi(id).useSearch()`. */
    findSearchReads: (node: SgNode): RouteRead[] => findRouteReads(node, api, [api.searchHook]),
    findParamReads: (node: SgNode): RouteRead[] => findRouteReads(node, api, [api.paramsHook]),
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

/** An import of the router's exports, as a statement: names sorted, a name may carry `as` or `type`. */
export function importStatement(names: readonly string[]): string {
  return `import { ${[...new Set(names)].sort().join(", ")} } from "${PACKAGE}";`;
}

export type TanstackReactRouter = ReturnType<typeof tanstackReactRouter>;
