// next/headers on TanStack Start's request APIs. Written by the Next.js to TanStack Start codemod.
// Only server code calls these; on a client navigation the request is the server function's call.
// createServerOnlyFn lets client bundles import this module (Next.js allowed that in shared files);
// a call from the browser throws.
import { createServerOnlyFn } from "@tanstack/react-start";
import { deleteCookie, getCookies, getRequestHeaders, setCookie } from "@tanstack/react-start/server";
import { syncable } from "./syncable";

export type ReadonlyHeaders = Headers;

// Match Next 16's public async return type. At runtime the resolved Headers
// methods remain accessible synchronously for dependencies compiled for older Next.
export const headers = createServerOnlyFn((): Promise<ReadonlyHeaders> =>
  syncable<ReadonlyHeaders>(new Headers(getRequestHeaders() as HeadersInit)));

export interface RequestCookie {
  name: string;
  value: string;
}

const readCookies = () => {
  const all = (): RequestCookie[] => Object.entries(getCookies()).map(([name, value]) => ({ name, value: String(value) }));
  return {
    get: (name: string): RequestCookie | undefined => all().find((c) => c.name === name),
    getAll: (name?: string): RequestCookie[] => all().filter((c) => name === undefined || c.name === name),
    has: (name: string): boolean => all().some((c) => c.name === name),
    set: (name: string, value: string, options?: Parameters<typeof setCookie>[2]) => setCookie(name, value, options),
    delete: (name: string) => deleteCookie(name),
    toString: () => all().map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join("; "),
  };
};

/** The store returned by the migrated cookies() API. */
export type ReadonlyRequestCookies = ReturnType<typeof readCookies>;
export const cookies = createServerOnlyFn((): Promise<ReadonlyRequestCookies> => syncable(readCookies()));
