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
} from "@tanstack/react-router";
import { requireClientComponent } from "./client-hook";

export enum RedirectType {
  push = "push",
  replace = "replace",
}

/** Next's incremental HTML insertion has no equivalent in Start's SSR response.
 * This compatibility hook is intentionally inert; move essential markup into the document. */
export function useServerInsertedHTML(_callback: () => ReactNode): void {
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
      push: (href, options) => void router.navigate({ href, ...(options?.scroll === undefined ? {} : { resetScroll: options.scroll }) }),
      replace: (href, options) => void router.navigate({ href, replace: true, ...(options?.scroll === undefined ? {} : { resetScroll: options.scroll }) }),
      back: () => router.history.back(),
      forward: () => router.history.forward(),
      refresh: () => void router.invalidate(),
      prefetch: (href) => void router.preloadRoute({ href } as never).catch(() => undefined),
    }),
    [router],
  );
}

export function usePathname(): string {
  requireClientComponent("usePathname");
  return useLocation({ select: (location) => location.pathname });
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
  const searchStr = useLocation({ select: (location) => location.searchStr });
  return useMemo(() => new ReadonlyURLSearchParams(searchStr), [searchStr]);
}

export function useParams<T extends Record<string, string | string[]> = Record<string, string | string[]>>(): T {
  requireClientComponent("useParams");
  return useRouterParams({ strict: false }) as unknown as T;
}

/**
 * The path segments below the layout that renders the calling component: the nearest route match
 * stands for that layout. Route groups aren't segments here, as they are in Next.js.
 */
export function useSelectedLayoutSegments(_parallelRoutesKey?: string): string[] {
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
