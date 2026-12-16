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

/** A JSON list of strings vite.config gives the server build (an empty list in the browser, or if it isn't one). */
function stringList(json: string | undefined): string[] {
  try {
    const value: unknown = JSON.parse(json ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item !== "") : [];
  } catch {
    return [];
  }
}

/**
 * next.config's experimental.serverActions.allowedOrigins (what Next.js reads), from app.config when the app
 * builds: hosts besides the app's own that may call, matched as Next.js matches them (./next/allowed-origins).
 */
const allowedOrigins = stringList(process.env.NEXT_TO_START_ALLOWED_ORIGINS);
/**
 * app.config's publicOrigins: the origins browsers use for the app (`https://app.example.com`) when a proxy in
 * front of the server changes the Host, so the request's own URL doesn't show the origin the browser sends.
 */
const publicOrigins = stringList(process.env.NEXT_TO_START_PUBLIC_ORIGINS);

/** The app's own origins: the request's, and app.config's publicOrigins (its name behind a Host-rewriting proxy). */
function isOwnOrigin(origin: string, request: Request): boolean {
  return origin === new URL(request.url).origin || publicOrigins.includes(origin);
}

/** How an Origin header relates to the app: its own origin, a host in allowedOrigins, or another. */
function originKind(origin: string, request: Request): "own" | "allowed" | "other" {
  if (isOwnOrigin(origin, request)) return "own";
  if (isAllowedOrigin(origin, allowedOrigins)) return "allowed";
  return "other";
}

/** Whether a Referer is a page of one of the app's own origins. */
function ownReferer(referer: string, request: Request): boolean {
  try {
    return isOwnOrigin(new URL(referer).origin, request);
  } catch {
    return false;
  }
}

// Start's own CSRF protection for server functions (every one: server actions, data functions, ones added
// later): a call has to show it comes from the app, or it gets 403. Start installs it by itself only in an app
// without a Start entry, and this file is the app's Start entry, so it's listed here, first. Removing it opens
// every server function to cross-site form posts.
//
// A call must pass both Next.js's check (an Origin header, when there is one, must be the app's own origin or an
// allowedOrigins host) and Start's (fetch metadata must be same-origin). "Own" includes app.config's
// publicOrigins: other names of the app's own origin, treated exactly like it. Only the exact values in the table
// pass; any other Sec-Fetch-Site (empty, repeated, unknown) is refused.
//
//   Origin \ Sec-Fetch-Site   absent            same-origin   same-site   cross-site   none     other
//   own (or publicOrigins)     allow             allow         refuse      refuse       refuse   refuse
//   allowedOrigins host        allow             refuse        allow       allow        refuse   refuse
//   other                      refuse            refuse        refuse      refuse       refuse   refuse
//   absent                     Referer (below)   allow         refuse      refuse       refuse   refuse
//
// The one widening over Start's default, by the app's own explicit config: an allowedOrigins host may call, with
// metadata absent or cross-site or same-site (it is another site); same-origin from it is a contradiction.
// With neither Origin nor Sec-Fetch-Site, a Referer on one of the app's own origins passes; any other Referer,
// or none, is refused (Next.js lets a call without Origin through; Start doesn't).
const serverFunctionCsrf = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
  secFetchSite: (site, ctx) => {
    const origin = ctx.request.headers.get("Origin");
    const kind = origin === null ? "absent" : originKind(origin, ctx.request);
    if (kind === "own" || kind === "absent") return site === "same-origin";
    if (kind === "allowed") return site === "cross-site" || site === "same-site";
    return false;
  },
  origin: (origin, ctx) => originKind(origin, ctx.request) !== "other",
  referer: (referer, ctx) => ownReferer(referer, ctx.request),
});

export const startInstance = createStart(() => ({
  requestMiddleware: [serverFunctionCsrf],
  functionMiddleware: [nextPageRequest],
}));
