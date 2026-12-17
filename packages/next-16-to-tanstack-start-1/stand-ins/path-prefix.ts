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

/** The router's rewrite for the proxy's prefix, or undefined when the proxy rewrote under none. */
export function pathPrefixRewrite(): LocationRewrite | undefined {
  const prefix = pathPrefix();
  if (!prefix) return undefined;
  return {
    input: ({ url }) => {
      if (hasPrefix(url.pathname, prefix)) return undefined;
      // "/" becomes "/en/": "/en" would also match a catch-all route under the prefix.
      url.pathname = `${prefix}${url.pathname}`;
      return url;
    },
    output: ({ url }) => {
      if (!hasPrefix(url.pathname, prefix)) return undefined;
      url.pathname = url.pathname.slice(prefix.length) || "/";
      return url;
    },
  };
}
