/** Next's default document redirect Content-Type; not a proxy, action, or route-handler response. */
export function defaultPageRedirectType(headers: Headers, status: number, explicit?: string): void {
  if (status === 307 && !headers.has("content-type"))
    headers.set("content-type", explicit ?? "text/html; charset=utf-8");
}
