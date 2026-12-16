// Start's entry (vite.config: tanstackStart({ start: { entry } })). Written by the Next.js to TanStack Start
// codemod. Under Next.js a client navigation asks the server for the page itself, so next.config's
// redirects, proxy.ts and headers() see the page's URL, and a layout that redirects to
// `/login?redirect=<path>` gets the path. Under Start the router calls route loaders as server functions
// at a fixed URL. On the server, this middleware runs those checks for the route the function belongs
// to (src/start/next/request.ts, pageChecks) and throws the redirect they answer with, which the router
// follows. The browser sends the location it is going to only as a hint, which the server takes just
// when that route serves it with the call's params.
import { createMiddleware, createStart } from "@tanstack/react-start";
import { appendResponseHeader, getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { isRedirect, redirect, type AnyRouter } from "@tanstack/react-router";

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
    const { SERVER_FUNCTION_PAGES } = await import("./server-function-pages");
    const { serverFnMeta, data } = call as { serverFnMeta?: { filename?: string }; data?: { params?: unknown } };
    const checks = await pageChecks(request, { filename: serverFnMeta?.filename, params: data?.params, pages: SERVER_FUNCTION_PAGES });
    for (const [key, value] of checks.responseHeaders) {
      if (key === "set-cookie") appendResponseHeader(key, value);
      else setResponseHeader(key, value);
    }
    const thrown = pageRedirect(checks.redirect);
    if (thrown) throw thrown;
    try {
      return await withPageHeaders(checks.headers, () => next());
    } catch (error) {
      throw withReturnTo(error, checks.returnTo);
    }
  });

/** A redirect the function threw, with the page the browser was going to as its return value (pageChecks). */
function withReturnTo(error: unknown, returnTo: (location: string) => string): unknown {
  if (!isRedirect(error)) return error;
  const options = error.options as { href?: string; to?: unknown; search?: unknown };
  if (typeof options.href === "string") {
    const href = returnTo(options.href);
    return href === options.href ? error : redirect({ ...error.options, href });
  }
  if (typeof options.to === "string" && options.search && typeof options.search === "object") {
    const query = new URLSearchParams(Object.entries(options.search as Record<string, unknown>).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
    const location = returnTo(`${options.to}?${query}`);
    if (location === `${options.to}?${query}`) return error;
    const search = { ...(options.search as Record<string, unknown>), ...Object.fromEntries(new URL(location, "http://local").searchParams) };
    return redirect({ ...error.options, search } as Parameters<typeof redirect>[0]);
  }
  return error;
}

export const startInstance = createStart(() => ({ functionMiddleware: [nextPageRequest] }));
