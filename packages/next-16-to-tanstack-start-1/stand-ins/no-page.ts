// Run npm run test:built after changing this file: route files call it in the browser and on the server.
import { notFound, rootRouteId } from "@tanstack/react-router";

/**
 * A URL no page serves is Next.js's root 404, and none of the layouts above it run. That is a layout's
 * own URL, a URL nothing matches (the router then matches the deepest layout it can), and a required
 * catch-all's bare URL. The migration marks each page route `staticData: { nextToStartPage: true }`
 * (`"splat"` for a required catch-all, a page only with a non-empty splat), and every beforeLoad below
 * the root that can run before the page's (every layout's, a guarded one before its guard, the index
 * under a layout with no page, and the required catch-all's) starts with this. Unless the deepest match
 * is a page, the root's not-found is thrown before any layout's guard, metadata or loader runs (the
 * root's own loader still runs: the 404 renders inside the root layout): it fails closed.
 */
export function noPageNotFound(matches: readonly { staticData?: unknown; params?: unknown }[]): void {
  const last = matches.at(-1);
  if (!isPage(last)) throw notFound({ routeId: rootRouteId, data: { nextToStartUnmatched: true } });
}

function isPage(match: { staticData?: unknown; params?: unknown } | undefined): boolean {
  const data = match?.staticData;
  if (typeof data !== "object" || data === null || !("nextToStartPage" in data)) return false;
  if (data.nextToStartPage === true) return true;
  if (data.nextToStartPage !== "splat") return false;
  const params = match?.params;
  return typeof params === "object" && params !== null && "_splat" in params
    && typeof params._splat === "string" && params._splat !== "";
}
