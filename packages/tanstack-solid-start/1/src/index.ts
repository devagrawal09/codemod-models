import { tanstackSolidRouter } from "@codemod-models/tanstack-solid-router-1";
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

export type TanstackSolidStartOptions = Omit<TanstackStartOptions, "adapters">;

/**
 * TanStack Start for Solid: the core model on `@tanstack/solid-start` apps, with the Solid
 * router model for their routes and Solid's side of Start (its packages' entries, and the Solid
 * plugin the Vite config needs beside Start's). Call it inside a step.
 */
export function tanstackSolidStart(options: TanstackSolidStartOptions = {}) {
  const core = tanstackStart({ ...options, adapters: [ADAPTER] });
  return {
    ...core,
    /** The adapter the core model was given. */
    adapter: ADAPTER,
    /** The package Start's API is imported from: `@tanstack/solid-start`. */
    packageName: PACKAGE,
    modules: MODULES,
    /** The Solid router model with this app's router options (routes, links, route reads, add/move/remove routes). */
    router: (opts: { project?: string } = {}) => {
      const app = core.project(opts.project);
      return tanstackSolidRouter({ config: app.routerConfig, project: app.dir, checkVersion: options.checkVersion });
    },
    /** The API names a version of `@tanstack/solid-start` takes (`apisFor("1.170.0").validator`), before any app declares it. */
    apisFor,
    /** The imports and plugin calls vite.config needs for Start on Solid. */
    vitePlugins,
  };
}

/** The API names a version of `@tanstack/solid-start` takes, for code written before the app declares it. */
export function apisFor(version: string): StartApis {
  return coreApisFor(version, PACKAGE);
}

/**
 * The imports and plugin calls vite.config needs for Start on Solid, in the order the plugins
 * run: Start's plugin, then `vite-plugin-solid` compiling JSX for server rendering.
 */
export function vitePlugins(): VitePlugins {
  const start = coreVitePlugins(PACKAGE);
  return {
    imports: [...start.imports, 'import viteSolid from "vite-plugin-solid";'],
    plugins: [...start.plugins, "viteSolid({ ssr: true })"],
  };
}

export type TanstackSolidStart = ReturnType<typeof tanstackSolidStart>;
