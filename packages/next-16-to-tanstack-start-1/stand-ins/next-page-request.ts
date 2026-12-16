// Start's entry (vite.config: tanstackStart({ start: { entry } })). Written by the Next.js to TanStack Start
// codemod. Under Next.js a client navigation asks the server for the page itself, so next.config's
// redirects, proxy.ts and headers() see the page's URL, and a layout that redirects to
// `/login?redirect=<path>` gets the path. Under Start the router calls route loaders as server functions
// at a fixed URL. On the server, this middleware runs those checks for the route the function belongs
// to (src/start/next/request.ts, pageChecks) and throws the redirect they answer with, which the router
// follows. The browser sends the location it is going to only as a hint, which the server takes just
// when that route serves it with the call's params.
import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import { appendResponseHeader, getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { redirect, type AnyRouter } from "@tanstack/react-router";

import { isAllowedOrigin } from "./next/allowed-origins";
import { PAGE_LOCATION_HEADER } from "./next/page-headers";

let pageRouter: AnyRouter | undefined;

/** The browser's router, whose target location server function calls carry (src/router.tsx sets it). */
export function setPageRouter(router: AnyRouter): void {
  if (typeof window !== "undefined") pageRouter = router;
}

/** The location the router is loading (or showing), as a path with its search and hash. */
export function pageLocation(router: AnyRouter | undefined = pageRouter): string | null {
  const location = (router?.latestLocation ?? null) as { href?: string; publicHref?: string } | null;
  const href = location?.publicHref ?? location?.href;
  return typeof href === "string" && href.startsWith("/") ? href : null;
}

/** `<status> <location>` or `reload <path>`, as pageChecks answered, as the router's redirect. */
export function pageRedirect(value: string | null | undefined) {
  if (!value) return null;
  const space = value.indexOf(" ");
  const kind = value.slice(0, space);
  const href = value.slice(space + 1);
  if (!href) return null;
  if (kind === "reload") return redirect({ href, reloadDocument: true });
  const status = Number(kind);
  const external = !href.startsWith("/");
  return redirect({ href, statusCode: Number.isInteger(status) ? status : 307, ...(external ? { reloadDocument: true } : {}) });
}

const nextPageRequest = createMiddleware({ type: "function" })
  .client(({ next }) => {
    const href = typeof window === "undefined" ? null : pageLocation();
    return href ? next({ headers: { [PAGE_LOCATION_HEADER]: href } }) : next();
  })
  .server(async ({ next, ...call }) => {
    const request = getRequest();
    // A call made on the server while it renders a document: the pipeline already ran for that URL.
    if (!request || !new URL(request.url).pathname.startsWith(process.env.TSS_SERVER_FN_BASE ?? "/_serverFn/")) return next();
    const { pageChecks, withPageHeaders } = await import("./next/request");
    const { serverFnMeta, data } = call as { serverFnMeta?: { filename?: string }; data?: { params?: unknown } };
    const checks = await pageChecks(request, { filename: serverFnMeta?.filename, params: data?.params });
    for (const [key, value] of checks.responseHeaders) {
      if (key === "set-cookie") appendResponseHeader(key, value);
      else setResponseHeader(key, value);
    }
    const thrown = pageRedirect(checks.redirect);
    if (thrown) throw thrown;
    return withPageHeaders(checks.headers, () => next());
  });

/**
 * next.config's serverActions.allowedOrigins (or experimental.serverActions.allowedOrigins), which
 * vite.config gives the server build from app.config when the app builds: hosts, as Next.js compares
 * them with the Origin header's host, with `*` and `**` wildcards. Empty in the browser.
 */
const allowedOrigins: string[] = (() => {
  try {
    const value: unknown = JSON.parse(process.env.NEXT_TO_START_ALLOWED_ORIGINS ?? "[]");
    return Array.isArray(value) ? value.filter((origin): origin is string => typeof origin === "string" && origin !== "") : [];
  } catch {
    return [];
  }
})();

// Start's own CSRF protection for server functions (server actions included): a call has to prove it's
// same-origin by Sec-Fetch-Site, Origin or Referer, or it gets 403. Start installs it by itself only in
// an app without a Start entry, and this file is the app's Start entry, so it's listed here, first.
// Removing it opens every server function to cross-site form posts. A host in allowedOrigins may also call.
const serverFunctionCsrf = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
  ...(allowedOrigins.length
    ? {
        secFetchSite: (site, ctx) => site === "same-origin" || isAllowedOrigin(ctx.request.headers.get("Origin"), allowedOrigins),
        origin: (origin, ctx) => origin === new URL(ctx.request.url).origin || isAllowedOrigin(origin, allowedOrigins),
      }
    : {}),
});

export const startInstance = createStart(() => ({
  requestMiddleware: [serverFunctionCsrf],
  functionMiddleware: [nextPageRequest],
}));
