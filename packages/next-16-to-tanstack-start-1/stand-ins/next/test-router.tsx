// Next.js's app router contexts for component tests, on TanStack Router. Written by the Next.js to
// TanStack Start codemod: a test that mounted Next.js's private AppRouterContext, PathnameContext and
// SearchParamsContext renders its UI under a router at the same URL instead, which next/navigation's
// hooks (./navigation.ts) read.
import type { ReactNode } from "react";
import { createBrowserHistory, createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider, type AnyRouter } from "@tanstack/react-router";

import { parseSearch, stringifySearch } from "../search";

export interface NextRouterTestOptions {
  /** What the test's PathnameContext provided. */
  pathname: string;
  /** What its SearchParamsContext provided. */
  search?: URLSearchParams | string | null;
  /**
   * "browser" navigates window.history, as a test router whose push and replace called
   * window.history did; "memory" keeps the URL in the router.
   */
  history?: "browser" | "memory";
}

let previous: AnyRouter | undefined;

/** `ui` under a loaded router at `pathname` and `search`: render the element this resolves to. */
export async function nextRouterTestUi({ pathname, search, history = "memory" }: NextRouterTestOptions, ui: ReactNode) {
  // A browser history patches window.history; the previous test's router lets go of it.
  previous?.history.destroy();
  const query = search === null || search === undefined ? "" : String(search).replace(/^\?/, "");
  const href = `${pathname}${query ? `?${query}` : ""}`;
  if (history === "browser") window.history.replaceState(window.history.state, "", `${href}${window.location.hash}`);
  const rootRoute = createRootRoute({ component: () => ui });
  // Any path matches, so the UI stays rendered wherever the test navigates.
  const routeTree = rootRoute.addChildren([createRoute({ getParentRoute: () => rootRoute, path: "$" })]);
  const router = createRouter({
    routeTree,
    history: history === "browser" ? createBrowserHistory() : createMemoryHistory({ initialEntries: [href] }),
    // Search params stay strings, as in the app's router.
    parseSearch,
    stringifySearch,
  });
  previous = router;
  await router.load();
  return <RouterProvider router={router} />;
}
