// A proxy.ts that rewrites every path under one prefix (a locale or a tenant: `/polls` is served by
// `/en/polls`). Written by the Next.js to TanStack Start codemod. Next.js keeps the browser's URL and
// serves the rewritten route; here the router reads browser URLs with the prefix added and shows them
// without it. The server learns the prefix from the proxy's rewrite (support/next/request.ts) and hands
// it to the browser in a cookie.
import type { LocationRewrite } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { PATH_PREFIX_HEADER } from "./next/internal-headers";

// Set by support/next/request.ts, which removes a client's PATH_PREFIX_HEADER from every request first.
const PATH_PREFIX_COOKIE = "__next_path_prefix";

const pathPrefix = createIsomorphicFn()
  .server(() => {
    try {
      return getRequest().headers.get(PATH_PREFIX_HEADER) ?? "";
    } catch {
      return "";
    }
  })
  .client(() => decodeURIComponent(new RegExp(`(?:^|; )${PATH_PREFIX_COOKIE}=([^;]*)`).exec(document.cookie)?.[1] ?? ""));

const hasPrefix = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/** What this needs of the app's router (src/router.tsx hands it over once it exists): which routes a path is. */
interface PageMatcher {
  getMatchedRoutes(pathname: string): readonly [unknown, Record<string, string>, { id: string } | undefined];
  routesById: Record<string, { children?: unknown; options?: { staticData?: { nextToStartPage?: unknown } } }>;
}
let matcher: PageMatcher | null = null;

/** Called by src/router.tsx with the router it made, so the prefix is added only where it names a page. */
export function setPathPrefixRouter(router: unknown): void {
  matcher = router as PageMatcher;
}

/** Whether the router matches `pathname` exactly to a page (not a layout, not the fallback); null before it exists. */
function isPage(pathname: string): boolean | null {
  if (!matcher) return null;
  try {
    const [, params, found] = matcher.getMatchedRoutes(pathname);
    const route = found ? matcher.routesById[found.id] : undefined;
    const mark = route?.options?.staticData?.nextToStartPage;
    const splat = params["_splat"] ?? params["*"];
    return Boolean(found && !("**" in params) && (mark === true || (mark === "splat" && typeof splat === "string" && splat !== "")));
  } catch {
    return null;
  }
}

/** The router's rewrite for the proxy's prefix, or undefined when the proxy rewrote under none. */
export function pathPrefixRewrite(): LocationRewrite | undefined {
  const prefix = pathPrefix();
  if (!prefix) return undefined;
  return {
    input: ({ url }) => {
      if (hasPrefix(url.pathname, prefix)) return undefined;
      // "/" becomes "/en/": "/en" would also match a catch-all route under the prefix.
      const prefixed = `${prefix}${url.pathname}`;
      // A URL that is a page as it's written and none under the prefix (another locale's, /fr/about under /en) is
      // left as written: its loader's call reaches the server, where proxy.ts routes it (Next.js's redirects it to
      // /about with the fr cookie), and the server answers with that redirect or a fresh document load.
      if (isPage(prefixed) === false && isPage(url.pathname) === true) return undefined;
      url.pathname = prefixed;
      return url;
    },
    output: ({ url }) => {
      if (!hasPrefix(url.pathname, prefix)) return undefined;
      url.pathname = url.pathname.slice(prefix.length) || "/";
      return url;
    },
  };
}
