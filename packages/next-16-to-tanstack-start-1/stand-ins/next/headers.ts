// next/headers on TanStack Start's request APIs. Written by the Next.js to TanStack Start codemod.
// Only server code calls these; on a client navigation the request is the server function's call.
// createServerOnlyFn lets client bundles import this module (Next.js allowed that in shared files);
// a call from the browser throws.
import { createServerOnlyFn } from "@tanstack/react-start";
import { deleteCookie, getCookies, getRequestHeaders, setCookie } from "@tanstack/react-start/server";
import { markRevalidated } from "./cache";
import { syncable } from "./syncable";

export type ReadonlyHeaders = Headers;

// Match Next 16's public async return type. At runtime the resolved Headers
// methods remain accessible synchronously for dependencies compiled for older Next.
// In a route's server function called by the browser, the headers are the page's, as proxy.ts passed
// them on (src/start/next/request.ts sets them for the call).
const pageHeaders = () =>
  (globalThis as { __nextToStartPageHeaders?: { getStore(): Headers | undefined } }).__nextToStartPageHeaders?.getStore();

export const headers = createServerOnlyFn((): Promise<ReadonlyHeaders> =>
  syncable<ReadonlyHeaders>(new Headers(pageHeaders() ?? (getRequestHeaders() as HeadersInit))));

export interface RequestCookie {
  name: string;
  value: string;
}

type CookieOptions = NonNullable<Parameters<typeof setCookie>[2]>;

function writeCookie(cookie: RequestCookie & CookieOptions): void;
function writeCookie(name: string, value: string, options?: CookieOptions): void;
function writeCookie(nameOrCookie: string | (RequestCookie & CookieOptions), value?: string, options?: CookieOptions): void {
  if (typeof nameOrCookie === "string") {
    if (value === undefined) throw new TypeError("cookies().set(name, value) needs a value");
    setCookie(nameOrCookie, value, options);
  } else {
    const { name, value, ...options } = nameOrCookie;
    setCookie(name, value, options);
  }
  markRevalidated();
}

// cookies() resolves to this store (syncable: also readable synchronously, as older Next.js code does);
// set takes either Next.js signature, set(name, value, options) or set({ name, value, ...options }).
const readCookies = () => {
  const all = (): RequestCookie[] => Object.entries(getCookies()).map(([name, value]) => ({ name, value: String(value) }));
  return {
    get: (name: string): RequestCookie | undefined => all().find((c) => c.name === name),
    getAll: (name?: string): RequestCookie[] => all().filter((c) => name === undefined || c.name === name),
    has: (name: string): boolean => all().some((c) => c.name === name),
    set: writeCookie,
    delete: (name: string) => {
      deleteCookie(name);
      markRevalidated();
    },
    toString: () => all().map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join("; "),
  };
};

/** The store returned by the migrated cookies() API. */
export type ReadonlyRequestCookies = ReturnType<typeof readCookies>;
export const cookies = createServerOnlyFn((): Promise<ReadonlyRequestCookies> => syncable(readCookies()));
