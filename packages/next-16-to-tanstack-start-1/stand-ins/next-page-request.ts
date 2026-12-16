// Start's entry (vite.config: tanstackStart({ start: { entry } })). Written by the Next.js to TanStack Start
// codemod. Under Next.js a client navigation asks the server for the page itself, so next.config's
// redirects, proxy.ts and headers() see the page's URL, and a layout that redirects to
// `/login?redirect=<path>` gets the path. Under Start the router calls route loaders as server functions
// at a fixed URL. On the server, this middleware runs those checks for the route the function belongs
// to (src/start/next/request.ts, pageChecks) and throws the redirect they answer with, which the router
// follows. The browser sends the location it is going to; the server uses it only when the app's router
// says that URL is one the function serves, with the call's params (src/start/next/request.ts).
import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import { appendResponseHeader, getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { redirect, type AnyRouter } from "@tanstack/react-router";

import { isAllowedOrigin } from "./next/allowed-origins";
import { PAGE_LOCATION_HEADER } from "./next/page-headers";
import type { RouteMatcher } from "./next/request";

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
    const { serverFnMeta, data } = call as { serverFnMeta?: { id?: string; filename?: string; name?: string }; data?: { params?: unknown } };
    const checks = await pageChecks(request, { id: serverFnMeta?.id, filename: serverFnMeta?.filename, name: serverFnMeta?.name, params: data?.params, router: await appRouter() });
    for (const [key, value] of checks.responseHeaders) {
      if (key === "set-cookie") appendResponseHeader(key, value);
      else setResponseHeader(key, value);
    }
    const thrown = pageRedirect(checks.redirect);
    if (thrown) throw thrown;
    return withPageHeaders(checks.headers, () => next());
  });

/**
 * app.config's nextToStart.allowedOrigins, which vite.config gives the server build (an empty list in the browser): hosts
 * besides the app's own whose pages may call server functions, matched as Next.js matches them.
 */
const allowedOrigins: string[] = (() => {
  try {
    const value: unknown = JSON.parse(process.env.NEXT_TO_START_ALLOWED_ORIGINS ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item !== "") : [];
  } catch {
    return [];
  }
})();

/** Start's own Referer test (createCsrfMiddleware's isRefererSameOrigin): the Referer is a URL of the request's origin. */
function isRefererSameOrigin(referer: string, request: Request): boolean {
  const origin = new URL(request.url).origin;
  if (referer === origin) return true;
  if (!referer.startsWith(origin)) return false;
  const next = referer.charCodeAt(origin.length);
  return Number.isNaN(next) || next === 47 || next === 63 || next === 35;
}

// TanStack Start's own CSRF protection for server functions (every one: server actions, data functions, ones
// added later), exactly as Start installs it in an app without a Start entry: a call must show it's same-origin
// (Sec-Fetch-Site, else Origin, else Referer), or it gets 403. This file is the app's Start entry, so Start
// doesn't add it here by itself, and it's listed first. Removing it opens every server function to cross-site
// form posts.
//
// With app.config's nextToStart.allowedOrigins set, the one change from Start's default: a call whose Origin is a listed
// host (matched as Next.js matches allowedOrigins) passes with Sec-Fetch-Site cross-site or same-site, or none
// sent. Every other request gets exactly Start's answer, Referer included (same-origin only).
const serverFunctionCsrf = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
  ...(allowedOrigins.length
    ? {
        secFetchSite: (site: string, ctx: { request: Request }) =>
          site === "same-origin" || ((site === "cross-site" || site === "same-site") && isAllowedOrigin(ctx.request.headers.get("Origin"), allowedOrigins)),
        origin: (origin: string, ctx: { request: Request }) => origin === new URL(ctx.request.url).origin || isAllowedOrigin(origin, allowedOrigins),
        referer: (referer: string, ctx: { request: Request }) => isRefererSameOrigin(referer, ctx.request),
      }
    : {}),
});

// The app's own router (src/router.tsx), made once on the server: the checks ask it which routes a URL is,
// with the same tree and options it renders with.
let checksRouter: Promise<RouteMatcher | null> | undefined;
function appRouter(): Promise<RouteMatcher | null> {
  return (checksRouter ??= import("../router").then((module) => module.getRouter() as unknown as RouteMatcher).catch(() => null));
}

export const startInstance = createStart(() => ({
  requestMiddleware: [serverFunctionCsrf],
  functionMiddleware: [nextPageRequest],
}));
