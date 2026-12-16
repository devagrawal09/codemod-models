import { ADAPTER as ROUTER_ADAPTER } from "@codemod-models/tanstack-solid-router-1/adapter";
import type { StartAdapter } from "@codemod-models/tanstack-start-1";

/** The package Solid apps import TanStack Start from. */
export const PACKAGE = "@tanstack/solid-start";

/** Start's entries for Solid, by what apps import from them. */
export const MODULES = {
  /** `createServerFn`, `createMiddleware`, `createStart`. */
  start: PACKAGE,
  /** Request and response helpers for server code. */
  server: `${PACKAGE}/server`,
  /** The default server entry's handler and `createServerEntry`. */
  serverEntry: `${PACKAGE}/server-entry`,
  /** The Vite plugin. */
  vitePlugin: `${PACKAGE}/plugin/vite`,
} as const;

/** TanStack Start for Solid, as the core model takes it. */
export const ADAPTER: StartAdapter = {
  name: "solid",
  packageName: PACKAGE,
  earlierPackageNames: [],
  router: ROUTER_ADAPTER,
};
