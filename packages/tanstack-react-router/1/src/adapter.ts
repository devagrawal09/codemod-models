import type { RouterAdapter } from "@codemod-models/tanstack-router-1";

/** The package React apps import TanStack Router from. */
export const PACKAGE = "@tanstack/react-router";

/** The route options that hold a React component. */
export const COMPONENT_OPTIONS = ["component", "pendingComponent", "errorComponent", "notFoundComponent"] as const;
export type ComponentOption = (typeof COMPONENT_OPTIONS)[number];

/** The hooks that read one route's data. */
export const ROUTE_HOOKS = ["useSearch", "useParams", "useLoaderData", "useLoaderDeps", "useRouteContext", "useMatch"] as const;
export type RouteHook = (typeof ROUTE_HOOKS)[number];

/** TanStack Router for React, as the core model takes it. */
export const ADAPTER: RouterAdapter = {
  name: "react",
  packageName: PACKAGE,
  api: {
    link: "Link",
    navigateComponent: "Navigate",
    navigateHook: "useNavigate",
    routerHook: "useRouter",
    createLink: "createLink",
    outlet: "Outlet",
    paramsHook: "useParams",
    searchHook: "useSearch",
    routeHooks: ROUTE_HOOKS,
  },
  routeComponent: {
    name: "RouteComponent",
    page: 'function {name}() {\n  return <div>Hello "{id}"!</div>{end}\n}',
    layout: "function {name}() {\n  return <Outlet />{end}\n}",
  },
};
