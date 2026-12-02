import type { Major } from "./version.ts";

/** Exports of Solid's web renderer (`solid-js/web` in 1.x, `@solidjs/web` in 2.0). */
const WEB = new Set([
  "render",
  "hydrate",
  "Portal",
  "Dynamic",
  "dynamic",
  "isServer",
  "isDev",
  "renderToString",
  "renderToStringAsync",
  "renderToStream",
  "NoHydration",
  "Hydration",
  "HydrationScript",
  "getRequestEvent",
  "delegateEvents",
  "clearDelegatedEvents",
  "template",
  "insert",
  "spread",
  "style",
  "classList",
  "assign",
]);

/** Store exports (`solid-js/store` in 1.x, core in 2.0). */
const STORE = new Set([
  "createStore",
  "produce",
  "reconcile",
  "unwrap",
  "snapshot",
  "createMutable",
  "modifyMutable",
  "SetStoreFunction",
  "Store",
  "StoreNode",
  "DeepReadonly",
]);

/** The module to import Solid's `name` from in `major`. */
export function moduleFor(name: string, major: Major): string {
  if (WEB.has(name)) return major === 1 ? "solid-js/web" : "@solidjs/web";
  if (STORE.has(name) && major === 1) return "solid-js/store";
  return "solid-js";
}

/** 1.x subpath → 2.0 module. */
export const MOVED_MODULES: Record<string, string> = {
  "solid-js/web": "@solidjs/web",
  "solid-js/store": "solid-js",
  "solid-js/h": "@solidjs/h",
  "solid-js/html": "@solidjs/html",
  "solid-js/universal": "@solidjs/universal",
};

/** Exports renamed in 2.0 with the same meaning at the call site. */
export const RENAMED: Record<string, string> = {
  Suspense: "Loading",
  SuspenseList: "Reveal",
  ErrorBoundary: "Errored",
  mergeProps: "merge",
  unwrap: "snapshot",
  onMount: "onSettled",
  equalFn: "isEqual",
  getListener: "getObserver",
};

/**
 * 1.x exports with no 2.0 export of that name, and the helper that migrates
 * their uses. Imports of these are left for the helper to remove.
 */
export const REMOVED: Record<string, string> = {
  batch: "migrateBatch",
  on: "migrateEffect",
  createComputed: "(none: rewrite as createMemo or a split createEffect)",
  createResource: "migrateResource",
  startTransition: "(none: transitions are built in)",
  useTransition: "(none: transitions are built in)",
  onError: "(none: use <Errored> or an effect's error option)",
  catchError: "(none: use <Errored> or an effect's error option)",
  produce: "migrateProduce",
  createMutable: "(none: use createStore with draft setters)",
  modifyMutable: "(none: use createStore with draft setters)",
  observable: "(none: push out with createEffect)",
  Index: "migrateIndex",
  indexArray: "(none: use mapArray)",
  splitProps: "migrateSplitProps",
  createSelector: "(none: use createProjection)",
  resetErrorBoundaries: "(none: boundaries heal on their own)",
};
