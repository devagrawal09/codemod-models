// next/cache without Next.js's data cache. Written by the Next.js to TanStack Start codemod.
// unstable_cache keeps results in this server's memory, for `revalidate` seconds, until a tag or path
// it was cached under is revalidated. Immediate revalidation, refresh() and cookie writes in a server
// action make the page re-run its loaders once the action returns (actions.ts). "use cache" and its
// cacheLife()/cacheTag() don't cache; they are accepted.
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

interface Entry {
  value: Promise<unknown>;
  expires: number;
  tags: string[];
}

const entries = new Map<string, Entry>();
const revalidatedRequests = new WeakSet<Request>();

export const markRevalidated = createIsomorphicFn()
  .server(() => {
    try {
      revalidatedRequests.add(getRequest());
    } catch {
      // Not in a request (a script or a build step): nothing to re-render.
    }
  })
  .client(() => undefined);

/** True when code in the current request asked for the page to be revalidated. */
export const wasRevalidated = createIsomorphicFn()
  .server(() => {
    try {
      return revalidatedRequests.has(getRequest());
    } catch {
      return false;
    }
  })
  .client(() => false);

function invalidate(matches: (entry: Entry) => boolean, refreshPage = true): void {
  for (const [key, entry] of entries) if (matches(entry)) entries.delete(key);
  if (refreshPage) markRevalidated();
}

export function revalidateTag(tag: string, profile?: string | { expire?: number }): void {
  // A stale-while-revalidate profile like "max" doesn't immediately refresh the current Next page.
  invalidate((entry) => entry.tags.includes(tag), !profile || (typeof profile === "object" && profile.expire === 0));
}

export function updateTag(tag: string): void {
  invalidate((entry) => entry.tags.includes(tag));
}

/** Paths aren't recorded with entries, so a path revalidates everything unstable_cache holds. */
export function revalidatePath(path: string, type?: "layout" | "page"): void;
export function revalidatePath(): void {
  invalidate(() => true);
}

export function refresh(): void {
  markRevalidated();
}

export function unstable_cache<Args extends unknown[], Result>(
  fn: (...args: Args) => Promise<Result>,
  keyParts: string[] = [],
  options: { revalidate?: number | false; tags?: string[] } = {},
): (...args: Args) => Promise<Result> {
  const prefix = JSON.stringify([fn.toString(), keyParts]);
  return (...args: Args) => {
    const key = `${prefix}${JSON.stringify(args)}`;
    const now = Date.now();
    const cached = entries.get(key);
    if (cached && cached.expires > now) return cached.value as Promise<Result>;
    const value = fn(...args);
    const expires = options.revalidate ? now + options.revalidate * 1000 : Number.POSITIVE_INFINITY;
    entries.set(key, { value, expires, tags: options.tags ?? [] });
    // A failed call isn't cached.
    value.catch(() => entries.get(key)?.value === value && entries.delete(key));
    return value;
  };
}

export function unstable_noStore(): void {}
export const noStore = unstable_noStore;
export function cacheLife(profile: string | { stale?: number; revalidate?: number; expire?: number }): void;
export function cacheLife(): void {}
export const unstable_cacheLife = cacheLife;
export function cacheTag(...tags: string[]): void;
export function cacheTag(): void {}
export const unstable_cacheTag = cacheTag;
export function unstable_expirePath(path: string): void {
  revalidatePath(path);
}
export function unstable_expireTag(...tags: string[]): void {
  for (const tag of tags) revalidateTag(tag);
}
