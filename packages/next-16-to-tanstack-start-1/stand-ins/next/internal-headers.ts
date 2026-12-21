// The request headers only the request pipeline (src/start/next/request.ts) may set, for the code behind it.
// Every request has them removed where it enters the pipeline, before proxy.ts and before the router, so a
// client can't send one: what code downstream reads is always the pipeline's own value or nothing. Next.js
// removes its internal headers (x-middleware-*) from every incoming request the same way. No imports: the
// browser's router reads PATH_PREFIX_HEADER's module too (src/start/path-prefix.ts).

/** The prefix proxy.ts rewrote the path under (a locale): the router matches prefix + path (path-prefix.ts). */
export const PATH_PREFIX_HEADER = "x-next-path-prefix";

/** The request's own Cookie header, when proxy.ts set cookies for the route: pages API routes don't see those. */
export const ORIGINAL_COOKIE_HEADER = "x-next-original-cookie";

/** Next.js's own internal headers (x-middleware-next, -rewrite, -override-headers, -request-*), set on NextResponse. */
export const INTERNAL_HEADER_PREFIX = "x-middleware-";

/** Every internal request header by name, lowercased. */
export const INTERNAL_REQUEST_HEADERS: readonly string[] = [PATH_PREFIX_HEADER, ORIGINAL_COOKIE_HEADER];

/** Whether a request header is the pipeline's own (header names are case-insensitive). */
export function isInternalRequestHeader(name: string): boolean {
  const key = name.toLowerCase();
  return key.startsWith(INTERNAL_HEADER_PREFIX) || INTERNAL_REQUEST_HEADERS.includes(key);
}

/** `from` without any internal request header. */
export function withoutInternalHeaders(from: Headers): Headers {
  const headers = new Headers(from);
  for (const key of Array.from(headers.keys())) if (isInternalRequestHeader(key)) headers.delete(key);
  return headers;
}

/** Whether `from` carries an internal request header (a client sent one). */
export function hasInternalHeader(from: Headers): boolean {
  for (const key of from.keys()) if (isInternalRequestHeader(key)) return true;
  return false;
}
