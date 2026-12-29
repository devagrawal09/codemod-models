export const DYNAMIC_PAGE_CACHE_CONTROL = "private, no-cache, no-store, max-age=0, must-revalidate";

/** Document redirects only; not a proxy, action, or route-handler response. */
export function defaultPageRedirectType(headers: Headers, status: number, explicit?: string): void {
  if (status !== 307 && status !== 308) return;
  // Don't replace or obstruct redirects whose Web Response made its headers immutable.
  try {
    // A loader can redirect before the live HTML renderer applies its default.
    if (!headers.has("cache-control")) headers.set("cache-control", DYNAMIC_PAGE_CACHE_CONTROL);
    if (status === 307 && !headers.has("content-type")) headers.set("content-type", explicit ?? "text/html; charset=utf-8");
  }
  catch { /* The original redirect must still reach the caller. */ }
}
