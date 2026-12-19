/** Next's default document redirect Content-Type; not a proxy, action, or route-handler response. */
export function defaultPageRedirectType(headers: Headers, status: number, explicit?: string): void {
  if (status !== 307 || headers.has("content-type")) return;
  // Don't replace or obstruct redirects whose Web Response made its headers immutable.
  try { headers.set("content-type", explicit ?? "text/html; charset=utf-8"); }
  catch { /* The original redirect must still reach the caller. */ }
}
