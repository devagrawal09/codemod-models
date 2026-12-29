// Next.js's next/navigation API on TanStack Router. Written by the Next.js to TanStack Start
// codemod: same names and behavior, so call sites keep working unchanged.
import { useMemo, type ReactNode } from "react";
import {
  isRedirect,
  notFound as routerNotFound,
  redirect as routerRedirect,
  useLocation,
  useMatch,
  useParams as useRouterParams,
  useRouter as useTanStackRouter,
  useRouterState,
} from "@tanstack/react-router";
import { requireClientComponent } from "./client-hook";
import { nextParams, type ParamSpec } from "./route-params";
import { refreshVisiblePage } from "../shallow-history";
import { interceptedHref, interceptedNavigation, useSlotParams } from "../slots";

export enum RedirectType {
  push = "push",
  replace = "replace",
}

/** Next's incremental HTML insertion has no equivalent in Start's SSR response.
 * This compatibility hook is intentionally inert; move essential markup into the document. */
export function useServerInsertedHTML(callback: () => ReactNode): void;
export function useServerInsertedHTML(): void {
  requireClientComponent("useServerInsertedHTML");
}

/** Throws a redirect, like Next.js (`never` returns). */
export function redirect(url: string, type?: `${RedirectType}`): never {
  throw routerRedirect({ href: url, replace: type !== RedirectType.push });
}

export function permanentRedirect(url: string, type?: `${RedirectType}`): never {
  throw routerRedirect({ href: url, statusCode: 308, replace: type !== RedirectType.push });
}

export function notFound(): never {
  throw routerNotFound();
}

export function unstable_rethrow(error: unknown): void {
  if (isRedirect(error) || (typeof error === "object" && error !== null && "isNotFound" in error)) throw error;
}

export interface NavigateOptions {
  scroll?: boolean;
}

export interface AppRouterInstance {
  push(href: string, options?: NavigateOptions): void;
  replace(href: string, options?: NavigateOptions): void;
  back(): void;
  forward(): void;
  refresh(): void;
  prefetch(href: string): void;
}

export function useRouter(): AppRouterInstance {
  requireClientComponent("useRouter");
  const router = useTanStackRouter();
  return useMemo<AppRouterInstance>(
    () => ({
      // A URL an intercepting route of a mounted slot serves from here opens in that slot (src/start/slots.tsx).
      push: (href, options) => void router.navigate({ ...(interceptedNavigation(router, href) ?? { href }), ...(options?.scroll === undefined ? {} : { resetScroll: options.scroll }) } as never),
      replace: (href, options) => void router.navigate({ ...(interceptedNavigation(router, href) ?? { href }), replace: true, ...(options?.scroll === undefined ? {} : { resetScroll: options.scroll }) } as never),
      back: () => router.history.back(),
      forward: () => router.history.forward(),
      refresh: () => void refreshVisiblePage(router),
      prefetch: (href) => void router.preloadRoute({ href } as never).catch(() => undefined),
    }),
    [router],
  );
}

/**
 * The path as the URL spells it (`/one/%C3%A9`, `/one/..%2F..`), without the basePath, as Next.js reports it. The
 * router's own `pathname` is decoded (`/one/é`), so this reads the public href.
 */
export function usePathname(): string {
  requireClientComponent("usePathname");
  const basepath = useTanStackRouter().basepath;
  // While a slot shows an intercepting route, the URL is that route's, and the router's location the page under it.
  return useLocation({ select: (location) => shownPart(location, 0) ?? publicPathname(location.publicHref, basepath) ?? location.pathname });
}

/** The pathname (0) or search (1) of the URL an intercepting route shows over `location` (src/start/slots.tsx). */
function shownPart(location: { state?: unknown }, part: 0 | 1): string | undefined {
  const href = interceptedHref(location);
  return href?.replace(/#.*$/, "").split("?", 2)[part] ?? (href === undefined ? undefined : "");
}

function publicPathname(href: string | undefined, basepath: string | undefined): string | null {
  if (typeof href !== "string" || !href.startsWith("/")) return null;
  const end = href.search(/[?#]/);
  const path = end < 0 ? href : href.slice(0, end);
  const base = basepath && basepath !== "/" ? basepath.replace(/\/+$/, "") : "";
  if (!base) return path;
  if (path === base) return "/";
  return path.startsWith(`${base}/`) ? path.slice(base.length) : null;
}

/** URLSearchParams whose mutating methods throw, as Next.js's useSearchParams() hands back. */
export class ReadonlyURLSearchParams extends URLSearchParams {
  override append(): never {
    throw new Error("ReadonlyURLSearchParams can't be changed; copy it with new URLSearchParams(params) first");
  }
  override delete(): never {
    return this.append();
  }
  override set(): never {
    return this.append();
  }
  override sort(): never {
    return this.append();
  }
}

export function useSearchParams(): ReadonlyURLSearchParams {
  requireClientComponent("useSearchParams");
  const searchStr = useLocation({ select: (location) => shownPart(location, 1) ?? location.searchStr });
  return useMemo(() => new ReadonlyURLSearchParams(searchStr), [searchStr]);
}

/**
 * The params of the page the URL shows, as Next.js names and spells them: each item still encoded (`..%2F..`), a
 * catch-all as its list. The migration puts each page's params on its route (staticData.nextToStartParams).
 */
export function useParams<T extends Record<string, string | string[]> = Record<string, string | string[]>>(): T {
  requireClientComponent("useParams");
  const params = useRouterParams({ strict: false }) as Record<string, unknown>;
  const path = useRouterState({
    // The address bar can spell a non-matching URL after a shallow history write. Recover encoded
    // catch-all boundaries from the URL for the loaded matches, not the address just written.
    select: (state) => Object.hasOwn(state.location.state ?? {}, "__nextToStartShallow")
      ? state.resolvedLocation?.pathname ?? state.location.pathname
      : state.location.pathname,
  });
  const leaf = useRouterState({ select: (state) => state.matches.at(-1)?.routeId });
  const router = useTanStackRouter();
  // Generated route trees type this map with literal keys; the active match supplies a runtime key.
  const routesById = router.routesById as unknown as Record<string, { options?: { staticData?: { nextToStartParams?: ParamSpec } } } | undefined>;
  const route = leaf === undefined ? undefined : routesById[leaf];
  const spec = route?.options?.staticData?.nextToStartParams;
  // Next.js reads every parallel route's params: the pages the layouts' slots show add theirs.
  const slots = useSlotParams();
  return useMemo(() => ({ ...(spec ? nextParams(params, path, spec, "page") : params), ...slots }), [params, path, spec, slots]) as unknown as T;
}

/**
 * The path segments below the layout that renders the calling component: the nearest route match
 * stands for that layout. Route groups aren't segments here, as they are in Next.js.
 */
export function useSelectedLayoutSegments(parallelRoutesKey?: string): string[];
export function useSelectedLayoutSegments(): string[] {
  requireClientComponent("useSelectedLayoutSegments");
  const base = useMatch({ strict: false, select: (match) => match.pathname });
  const pathname = usePathname();
  return useMemo(() => {
    const rest = pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
    return rest.split("/").filter(Boolean).map((segment) => decodeURIComponent(segment));
  }, [base, pathname]);
}

export function useSelectedLayoutSegment(parallelRoutesKey?: string): string | null {
  requireClientComponent("useSelectedLayoutSegment");
  return useSelectedLayoutSegments(parallelRoutesKey)[0] ?? null;
}
