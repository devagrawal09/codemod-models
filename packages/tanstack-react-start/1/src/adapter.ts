import { ADAPTER as ROUTER_ADAPTER } from "@codemod-models/tanstack-react-router-1/adapter";
import type { StartAdapter } from "@codemod-models/tanstack-start-1";

/** The package React apps import TanStack Start from. */
export const PACKAGE = "@tanstack/react-start";

/** Start's entries for React, by what apps import from them. */
export const MODULES = {
  /** `createServerFn`, `createMiddleware`, `createStart`. */
  start: PACKAGE,
  /** Request and response helpers for server code. */
  server: `${PACKAGE}/server`,
  /** `renderServerComponent`, `createCompositeComponent`: React Server Components. */
  rsc: `${PACKAGE}/rsc`,
  /** The default server entry's handler and `createServerEntry`. */
  serverEntry: `${PACKAGE}/server-entry`,
  /** A module that may only be imported by server code. */
  serverOnly: `${PACKAGE}/server-only`,
  /** A module that may only be imported by client code. */
  clientOnly: `${PACKAGE}/client-only`,
  /** The Vite plugin. */
  vitePlugin: `${PACKAGE}/plugin/vite`,
} as const;

/** TanStack Start for React, as the core model takes it. Its first releases were published as `@tanstack/start`. */
export const ADAPTER: StartAdapter = {
  name: "react",
  packageName: PACKAGE,
  earlierPackageNames: ["@tanstack/start"],
  router: ROUTER_ADAPTER,
};
