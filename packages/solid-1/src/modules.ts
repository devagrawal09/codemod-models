/** Exports of Solid's web renderer. */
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

/** Exports of `solid-js/store`. */
const STORE = new Set([
  "createStore",
  "produce",
  "reconcile",
  "unwrap",
  "createMutable",
  "modifyMutable",
  "SetStoreFunction",
  "Store",
  "StoreNode",
  "DeepReadonly",
]);

/** The module to import Solid's `name` from: `solid-js/web`, `solid-js/store` or `solid-js`. */
export function moduleFor(name: string): string {
  if (WEB.has(name)) return "solid-js/web";
  if (STORE.has(name)) return "solid-js/store";
  return "solid-js";
}
