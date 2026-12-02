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
  "assign",
]);

/** The module to import Solid's `name` from: `@solidjs/web` for the web renderer's exports, else `solid-js`. */
export function moduleFor(name: string): string {
  return WEB.has(name) ? "@solidjs/web" : "solid-js";
}
