import { tanstackReactRouter } from "@codemod-models/tanstack-react-router-1";
import {
  apisFor as coreApisFor,
  tanstackStart,
  vitePlugins as coreVitePlugins,
  type StartApis,
  type TanstackStartOptions,
  type VitePlugins,
} from "@codemod-models/tanstack-start-1";
import { MODULES, PACKAGE, ADAPTER } from "./adapter.ts";

export type {
  AddServerFnOptions,
  AddServerRouteOptions,
  EnvironmentFn,
  Era,
  Middleware,
  ServerFn,
  ServerFnCall,
  ServerFnCode,
  ServerRoute,
  ServerRouteMethod,
  StartAdapter,
  StartApis,
  StartEntries,
  StartProject,
  TanstackStartOptions,
  VitePlugins,
} from "@codemod-models/tanstack-start-1";

export * from "./adapter.ts";

export type TanstackReactStartOptions = Omit<TanstackStartOptions, "adapters">;

/**
 * TanStack Start for React: the core model on `@tanstack/react-start` apps, with the React
 * router model for their routes and React's side of Start (its packages' entries and React
 * Server Components in the Vite config). Call it inside a step.
 */
export function tanstackReactStart(options: TanstackReactStartOptions = {}) {
  const core = tanstackStart({ ...options, adapters: [ADAPTER] });
  return {
    ...core,
    /** The adapter the core model was given. */
    adapter: ADAPTER,
    /** The package Start's API is imported from: `@tanstack/react-start`. */
    packageName: PACKAGE,
    modules: MODULES,
    /** The React router model with this app's router options (routes, links, route reads, add/move/remove routes). */
    router: (opts: { project?: string } = {}) => {
      const app = core.project(opts.project);
      return tanstackReactRouter({ config: app.routerConfig, project: app.dir, checkVersion: options.checkVersion });
    },
    /** The API names a version of `@tanstack/react-start` takes (`apisFor("1.170.0").validator`), before any app declares it. */
    apisFor,
    /** The imports and plugin calls vite.config needs for Start, with the React Server Components plugin after it when asked. */
    vitePlugins,
  };
}

/** The API names a version of `@tanstack/react-start` takes, for code written before the app declares it. */
export function apisFor(version: string): StartApis {
  return coreApisFor(version, PACKAGE);
}

/**
 * The imports and plugin calls vite.config needs for Start on React, in the order the plugins
 * run. `rsc` turns React Server Components on: Start's own option, and `@vitejs/plugin-rsc`
 * after it. `startEntry` names Start's entry module (`createStart`), and `clientEntry` its browser entry
 * (the one that hydrates), both relative to the source directory.
 */
export function vitePlugins(options: { rsc?: boolean; serverFileExclusions?: readonly string[]; startEntry?: string; clientEntry?: string } = {}): VitePlugins {
  const pairs = options.rsc ? ["rsc: { enabled: true }"] : [];
  // Start's entry module (global request and function middleware), relative to the source directory.
  if (options.startEntry) pairs.push(`start: { entry: ${JSON.stringify(options.startEntry)} }`);
  if (options.clientEntry) pairs.push(`client: { entry: ${JSON.stringify(options.clientEntry)} }`);
  if (options.serverFileExclusions?.length) {
    const matchers = options.serverFileExclusions.map((file) =>
      `new RegExp(${JSON.stringify(`^${file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`)})`,
    );
    // Supplying excludeFiles replaces Start's default list; retain its vendor exclusion.
    pairs.push(`importProtection: { server: { excludeFiles: ["**/node_modules/**", ${matchers.join(", ")}] } }`);
  }
  const start = coreVitePlugins(PACKAGE, pairs.length ? `{ ${pairs.join(", ")} }` : undefined);
  if (!options.rsc) return start;
  return {
    imports: [...start.imports, 'import rsc from "@vitejs/plugin-rsc";'],
    plugins: [...start.plugins, "rsc()"],
  };
}

export type TanstackReactStart = ReturnType<typeof tanstackReactStart>;
