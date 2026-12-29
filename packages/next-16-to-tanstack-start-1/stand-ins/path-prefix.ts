// A proxy.ts that rewrites every path under one prefix (a locale or a tenant: `/polls` is served by
// `/en/polls`). Written by the Next.js to TanStack Start codemod. Next.js keeps the browser's URL and
// serves the rewritten route; here the router reads browser URLs with the prefix added and shows them
// without it. The server learns the prefix from the proxy's rewrite (support/next/request.ts) and hands
// it to the browser in a cookie.
import type { AnyRouter, LocationRewrite } from "@tanstack/react-router";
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
  routesById: Record<string, { children?: unknown; options?: { staticData?: { nextToStartNoPage?: boolean; nextToStartPage?: boolean | "splat" } } }>;
}
let matcher: PageMatcher | null = null;

/** Called by src/router.tsx with the router it made, so the prefix is added only where it names a page. */
export function setPathPrefixRouter(router: unknown, requestContext?: () => unknown): void {
  matcher = router as PageMatcher;
  if (!requestContext) return;
  const instance = router as AnyRouter;
  let rewrittenDocument = false;
  let initialCommit = true;
  if (!instance.isServer) {
    // Native links, next/link and imperative navigation all commit a resolved URL here. Let Router
    // perform a document navigation (including blockers and replace) before it writes history if
    // only the server can answer. Preloads and history traversal never commit a new location.
    const clientPage = (next: Parameters<AnyRouter["commitLocation"]>[0]) => {
      if (next.external || rewrittenDocument) return false;
      if (next.maskedLocation) return true;
      const href = next.publicHref;
      const { pathname, search, hash } = new URL(href, instance.origin);
      // Apply the same input rewrite as a history event: the public URL can name a mounted page.
      const location = instance.parseLocation({ href, pathname, search, hash, state: next.state });
      return isPage(location.pathname, true);
    };
    const commit = instance.commitLocation;
    instance.commitLocation = next => {
      // Router canonicalizes its first match with a blocker-free replace. The server selected
      // this route, but replacing the public address with its internal pathname would undo the rewrite.
      if (rewrittenDocument && initialCommit) {
        initialCommit = false;
        if (next.ignoreBlocker && next.replace) {
          const canonical = instance.buildLocation({ to: instance.latestLocation.pathname, search: true, params: true, hash: true, state: true });
          if (next.publicHref === canonical.publicHref) return Promise.resolve();
        }
      }
      return commit(next.external || clientPage(next) ? next : { ...next, external: true });
    };
    // Hover and viewport preloads must never run a non-page's parent loaders or follow its redirect.
    const preload = instance.preloadRoute;
    instance.preloadRoute = async options => {
      if (!clientPage(instance.buildLocation(options as Parameters<AnyRouter["buildLocation"]>[0]))) return undefined;
      return preload(options);
    };
  }
  // A proxy can also *remove* a public mount before matching the page. Start
  // renders the destination. Hand its mount to this document (not a shared
  // cookie), before Router rematches the browser's public URL on hydration.
  instance.options.dehydrate = () => {
    const context = requestContext() as { nextToStartPublicMount?: string; nextToStartRewrittenPage?: string } | undefined;
    if (context?.nextToStartRewrittenPage) return { nextToStartRewrittenPage: context.nextToStartRewrittenPage };
    const mount = context?.nextToStartPublicMount;
    return mount ? { nextToStartPublicMount: mount } : {};
  };
  instance.options.hydrate = (data) => {
    const page: unknown = data?.["nextToStartRewrittenPage"];
    if (typeof page === "string" && page.startsWith("/") && !page.startsWith("//")) {
      // Hydrate the page the server already rendered. A new visit must run the rewrite again;
      // the same address can lead elsewhere after a cookie or query changes.
      rewrittenDocument = true;
      const alias = window.location.pathname;
      const parse = instance.parseLocation;
      // Only interpret history, not buildLocation({ href }), which also uses rewrite.input.
      // Commits from here use the public URL even if the internal destinations compare equal.
      instance.parseLocation = (entry, previous) => {
        if (entry.pathname !== alias) return parse(entry, previous);
        const href = page + entry.search + entry.hash;
        return { ...parse({ ...entry, pathname: page, href }, previous), publicHref: entry.href };
      };
      instance.updateLatestLocation();
      return;
    }
    const mount: unknown = data?.["nextToStartPublicMount"];
    if (typeof mount !== "string" || !mount.startsWith("/") || !hasPrefix(window.location.pathname, mount)) return;
    const initial = window.location.pathname;
    // Both native and migrated links call navigate. Router compares internal hrefs, so leaving an
    // alias for its own unprefixed URL otherwise does nothing. Ask the server about a non-page under
    // the mount too: it might be a proxy redirect or an asset, not a router 404.
    const navigate = instance.navigate;
    instance.navigate = (options) => {
      const to = options.href ?? options.to;
      if (!options.reloadDocument && typeof to === "string" && to.startsWith("/") && !to.startsWith("//") && !to.includes("$")) {
        const pathname = to.split(/[?#]/, 1)[0] ?? to;
        const reload = hasPrefix(pathname, mount)
          ? !isPage(pathname, true) && !isPage(pathname.slice(mount.length) || "/", true)
          : hasPrefix(window.location.pathname, mount) && pathname === instance.latestLocation.pathname;
        if (reload) return navigate({ ...options, reloadDocument: true });
      }
      return navigate(options);
    };
    instance.update({ context: { ...instance.options.context, nextToStartPublicMount: mount }, rewrite: {
      input: ({ url }) => {
        if (!hasPrefix(url.pathname, mount)) return undefined;
        const destination = url.pathname.slice(mount.length) || "/";
        // A single observed rewrite cannot prove that other real public routes are aliases.
        // Prefer an explicit sibling to a projected route, and leave non-pages alone.
        if (url.pathname !== initial && (isPage(url.pathname) || !isPage(destination, true))) return undefined;
        url.pathname = destination;
        return url;
      },
    } });
  };
}

/** Whether the router matches `pathname` exactly to a page (not a layout, not the fallback); null before it exists. */
function isPage(pathname: string, generated = false): boolean | null {
  if (!matcher) return null;
  try {
    const [, params, found] = matcher.getMatchedRoutes(pathname);
    const route = found ? matcher.routesById[found.id] : undefined;
    const page = route?.options?.staticData?.nextToStartPage;
    if (generated && (!page || (page === "splat" && !params["_splat"]))) return false;
    return Boolean(found && !("**" in params) && !route?.children && !route?.options?.staticData?.nextToStartNoPage);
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
