// Next.js's next/navigation API on TanStack Router. Written by the Next.js to TanStack Start
// codemod: same names and behavior, so call sites keep working unchanged.
import { useMemo, type ReactNode } from "react";
// Server Components also import redirects from this module. Read client-only hooks from the namespace.
import * as React from "react";
import {
  type AnyRouter,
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
import { nextParams, selectedSegments, type ParamSpec, type SegmentSpec } from "./route-params";
import { refreshVisiblePage } from "../shallow-history";
import { interceptedHref, interceptedNavigation, useSlotParams, useSlotSegments } from "../slots";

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
export function usePathname(): string;
export function usePathname(): string | null {
  requireClientComponent("usePathname");
  const router = useTanStackRouter({ warn: false });
  // useLocation requires a provider. Read the same store with an unconditional hook; the
  // client store is subscribable, while Router's SSR store only has a snapshot.
  const store: (AnyRouter["stores"]["location"] & {
    subscribe?(listener: () => void): { unsubscribe(): void };
  }) | undefined = router?.stores.location;
  const subscribe = React.useCallback((listener: () => void) => {
    const subscription = store?.subscribe?.(listener);
    return () => subscription?.unsubscribe();
  }, [store]);
  const snapshot = React.useCallback(() => {
    // Like Next's App Router type, the public signature is string; outside the provider
    // the runtime value is null, not the address bar of a standalone component render.
    if (!router) return null;
    const location = router.stores.location.get();
    // The server matches the destination; the browser window still has the public address.
    const context = router.options?.context as { nextToStartContext?: () => { nextToStartPublicPath?: string } | undefined } | undefined;
    const mountedPath = typeof window === "undefined" ? context?.nextToStartContext?.()?.nextToStartPublicPath : undefined;
    // An intercepting slot shows its URL while the router stays on the page under it.
    return shownPart(location, 0) ?? publicPathname(mountedPath ?? location.publicHref, router.basepath) ?? location.pathname;
  }, [router]);
  return React.useSyncExternalStore(subscribe, snapshot, snapshot);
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
  const mount = basepath?.replace(/^\/+|\/+$/g, "");
  const base = mount ? `/${mount}` : "";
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

/** The nearest match owns the layout. Its id includes one folder per source segment,
 * even for pathless layouts. Read the actual names from the page, not from the URL:
 * a group with a layout is spelled `_name` by the generated route tree. */
function useLayoutSelection(parallelRoutesKey: string) {
  const owner = useMatch({ strict: false });
  const leaf = useRouterState({ select: (state) => state.matches.at(-1) });
  const slot = useSlotSegments(owner.routeId, parallelRoutesKey, owner.loaderData);
  const router = useTanStackRouter();
  const context = router.options?.context as { nextToStartPublicMount?: string } | undefined;
  const location = useLocation();
  const path = useRouterState({ select: (state) => Object.hasOwn(state.location.state ?? {}, "__nextToStartShallow")
    ? state.resolvedLocation?.pathname ?? state.location.pathname : state.location.pathname });
  const segments = useMemo(() => {
    if (parallelRoutesKey !== "children" && slot) return slot;
    if (parallelRoutesKey === "children" && leaf) {
      const data = leaf.staticData as { nextToStartPage?: true | "splat"; nextToStartSegments?: SegmentSpec; nextToStartParams?: ParamSpec };
      const params = leaf.params as Record<string, unknown>;
      if (!data.nextToStartPage || (data.nextToStartPage === "splat" && !params["_splat"])) return ["_not-found"];
      if (data.nextToStartSegments) {
        if (owner.routeId === leaf.routeId) return [];
        const id: string = owner.routeId;
        const depth = id === "__root__" ? 0 : id.split("/").filter(Boolean).length;
        const values = nextParams(params, path, data.nextToStartParams ?? [], "page");
        return selectedSegments(data.nextToStartSegments.slice(depth), values);
      }
    }
    // An intercepted slot or a synthetic fixed-param page: preserve the old answer.
    const pathname = shownPart(location, 0) ?? publicPathname(context?.nextToStartPublicMount
      ? location.href : location.publicHref, router.basepath) ?? location.pathname;
    const rest = pathname.startsWith(owner.pathname) ? pathname.slice(owner.pathname.length) : pathname;
    return rest.split("/").filter(Boolean).map((segment) => decodeURIComponent(segment));
  }, [parallelRoutesKey, slot, leaf, owner.routeId, owner.pathname, path, location, context, router.basepath]);
  return { segments, selected: parallelRoutesKey !== "children" && slot ? segments.at(-1) : segments[0] };
}

export function useSelectedLayoutSegments(parallelRoutesKey = "children"): string[] {
  requireClientComponent("useSelectedLayoutSegments");
  return useLayoutSelection(parallelRoutesKey).segments;
}

export function useSelectedLayoutSegment(parallelRoutesKey = "children"): string | null {
  requireClientComponent("useSelectedLayoutSegment");
  const { selected } = useLayoutSelection(parallelRoutesKey);
  return selected === "__DEFAULT__" ? null : selected ?? null;
}
