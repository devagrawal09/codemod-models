// Run npm run test:built after changing this file: route files call it in the browser and on the server.
import { notFound, rootRouteId } from "@tanstack/react-router";

/**
 * A URL no page serves (only a layout) is Next.js's root 404, and none of the layouts above it run.
 * The migration writes an index route there marked `staticData: { nextToStartNoPage: true }`. Every
 * beforeLoad that can run before it (that index's own and each layout guard's) starts with this, so
 * the root's not-found is thrown before any layout's guard, metadata or loader runs.
 */
export function noPageNotFound(matches: readonly { staticData?: unknown }[]): void {
  const data = matches.at(-1)?.staticData;
  if (typeof data === "object" && data !== null && "nextToStartNoPage" in data && data.nextToStartNoPage === true)
    throw notFound({ routeId: rootRouteId });
}
