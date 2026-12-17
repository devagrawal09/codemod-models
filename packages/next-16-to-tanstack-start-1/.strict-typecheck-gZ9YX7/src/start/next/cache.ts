// next/cache without Next.js's data cache. Written by the Next.js to TanStack Start codemod.
// unstable_cache keeps results in this server's memory, for `revalidate` seconds, until a tag or path
// it was cached under is revalidated. revalidatePath(), revalidateTag(), updateTag() and refresh() in a
// server action also make the page re-run its loaders once the action returns (support/actions.ts), as
// Next.js re-renders it. "use cache" and its cacheLife()/cacheTag() don't cache; they are accepted.
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

interface Entry {
  value: Promise<unknown>;
  expires: number;
  tags: string[];
}

const entries = new Map<string, Entry>();
const revalidatedRequests = new WeakSet<Request>();

const markRevalidated = createIsomorphicFn()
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

function invalidate(matches: (entry: Entry) => boolean): void {
  for (const [key, entry] of entries) if (matches(entry)) entries.delete(key);
  markRevalidated();
}

export function revalidateTag(tag: string, _profile?: string | { expire?: number }): void {
  invalidate((entry) => entry.tags.includes(tag));
}

export function updateTag(tag: string): void {
  invalidate((entry) => entry.tags.includes(tag));
}

/** Paths aren't recorded with entries, so a path revalidates everything unstable_cache holds. */
export function revalidatePath(_path: string, _type?: "layout" | "page"): void {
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
export function cacheLife(_profile: string | { stale?: number; revalidate?: number; expire?: number }): void {}
export const unstable_cacheLife = cacheLife;
export function cacheTag(..._tags: string[]): void {}
export const unstable_cacheTag = cacheTag;
export function unstable_expirePath(path: string): void {
  revalidatePath(path);
}
export function unstable_expireTag(...tags: string[]): void {
  for (const tag of tags) revalidateTag(tag);
}
