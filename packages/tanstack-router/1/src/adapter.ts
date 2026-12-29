/**
 * One UI library's build of TanStack Router, as data: the package its apps import the router
 * from, and what differs by library (the components and hooks that navigate and read route data,
 * and the component a new route file starts with). The core model knows no library; an adapter
 * model, one per library, hands it one of these.
 */
export interface RouterAdapter {
  /** The library's name as the package spells it: `<name>` in `@tanstack/<name>-router`. */
  name: string;
  /** The package apps import the router's API from. */
  packageName: string;
  api: RouterAdapterApi;
  /** The component a new route file is given, or null when the library's route files hold no component code. */
  routeComponent: RouteComponentText | null;
}

/** The adapter's exports the core reads navigation and route data through, by what they do. */
export interface RouterAdapterApi {
  /** The link component. */
  link: string;
  /** The component that navigates when rendered. */
  navigateComponent: string;
  /** The hook that returns `navigate()`. */
  navigateHook: string;
  /** The hook that returns the router. */
  routerHook: string;
  /** The function that makes a link component from another component. */
  createLink: string;
  /** The component a layout route renders its child routes with. */
  outlet: string;
  /** The hook that reads a route's path params. */
  paramsHook: string;
  /** The hook that reads a route's search params. */
  searchHook: string;
  /** The hooks that read one route's data: its search, params, loader data, context and match. */
  routeHooks: readonly string[];
}

/** A placeholder route component as source text. `{name}` is the component's name, `{id}` the route id, `{end}` the statement end the project uses. */
export interface RouteComponentText {
  name: string;
  /** For a route that renders its own content. */
  page: string;
  /** For a layout route, rendering the outlet. */
  layout: string;
}

/** Every adapter is published as `@tanstack/<library>-router`. */
const ADAPTER_PACKAGE = /^@tanstack\/[a-z0-9]+-router$/;

/** Whether a module specifier is a router adapter's package, whichever library it is for. */
export function isRouterPackage(specifier: string): boolean {
  return ADAPTER_PACKAGE.test(specifier);
}
