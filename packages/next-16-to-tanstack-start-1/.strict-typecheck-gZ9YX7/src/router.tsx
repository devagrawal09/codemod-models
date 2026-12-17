// Written by the Next.js to TanStack Start codemod.
import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { routeTree } from "./routeTree.gen";
import { setActionRouter } from "./start/actions";
import { setPageRouter } from "./start/next-page-request";
import { pathPrefixRewrite } from "./start/path-prefix";
import { parseSearch, stringifySearch } from "./start/search";

export function getRouter() {
  const queryClient = new QueryClient();
  const rewrite = pathPrefixRewrite();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    // Search params stay strings, as Next.js pages read them.
    parseSearch,
    stringifySearch,
    // Paths proxy.ts rewrites under a prefix (a locale) keep their URL in the browser, as in Next.js. Only
    // when there is one: under exactOptionalPropertyTypes, `rewrite: undefined` isn't an absent option.
    ...(rewrite ? { rewrite } : {}),
    // The request pipeline applies Next's configured slash policy before matching.
    trailingSlash: process.env.NEXT_TO_START_HAS_BASE_PATH ? "preserve" : "never",
    // Paths match case-sensitively, as in Next.js and as proxy.ts matchers and next.config sources match
    // them (src/start/next/request.ts): otherwise /ADMIN would render /admin without the proxy running.
    caseSensitive: true,
    scrollRestoration: true,
    defaultPreload: "intent",
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  setActionRouter(router);
  // Server function calls from the browser carry the page the router is loading (src/start/next-page-request.ts).
  setPageRouter(router);
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
