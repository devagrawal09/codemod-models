/**
 * What adapter models build on: the readers of navigation and route data, which take the names
 * of the adapter's components and hooks. Workflows use them through an adapter model.
 */
export { findNavigations, findRouteReads } from "./read.ts";
export type { Navigation, NavigationKind, RouteRead, RouteHook } from "./read.ts";
export { routerApiOf, propertyOf, propertyValue, stringValue, languageOf } from "./bindings.ts";
export type { RouterAdapter, RouterAdapterApi, RouteComponentText } from "./adapter.ts";
