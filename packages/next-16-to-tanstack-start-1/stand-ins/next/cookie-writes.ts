// RSC and SSR can load separate copies of the helpers. Share names, never
// values, and let the request lifetime bound each set.
export interface CookieWriteStore {
  __nextToStartCookieWrites?: WeakMap<Request, Set<string>>;
}
const shared = globalThis as typeof globalThis & CookieWriteStore;

export function cookieWrites(request: Request, name: string): void {
  const writes = shared.__nextToStartCookieWrites ??= new WeakMap<Request, Set<string>>();
  const names = writes.get(request) ?? new Set<string>();
  names.add(name);
  writes.set(request, names);
}
