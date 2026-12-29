import { createServerOnlyFn } from "@tanstack/react-start";
import { appendResponseHeader, getRequest, getResponseHeaders, setResponseHeader } from "@tanstack/react-start/server";

export const connection = createServerOnlyFn(async (): Promise<void> => {
  getRequest(); // Throws when there's no Start request.
});

// Only a name written by the shim and returned by the route changes precedence.
export const finishRouteCookies = createServerOnlyFn((lines: string[], writes: WeakMap<Request, Set<string>>): void => {
  if (!writes) throw new Error("Route cookie tracking is missing from the Next server adapter");
  let request: Request;
  try {
    request = getRequest();
  } catch {
    return; // A direct call outside Start has no staged writes.
  }
  const written = writes.get(request);
  if (!written) return;
  const cookieName = (line: string) => line.slice(0, line.indexOf("=")).trim();
  const returned = lines.filter(line => written.has(cookieName(line)));
  const names = new Set(returned.map(cookieName));
  const isShared = (line: string) => names.has(cookieName(line));
  const staged = getResponseHeaders().getSetCookie();
  if (!staged.some(isShared)) return;
  appendResponseHeader("set-cookie", returned);
  // Start merges by cookie identity. Use that to find the non-conflicting staged writes,
  // but send the handler's own lines verbatim, including duplicates and their attributes.
  const raw = new Set(returned);
  const retained = getResponseHeaders().getSetCookie().filter(line => isShared(line) && !raw.has(line));
  // Browser defaults (notably an omitted Path) can make distinct framework
  // identities coincide. Keep the route's last write last on the wire.
  setResponseHeader("set-cookie", [...retained, ...lines]);
  // Native-only names keep Start's normal staged-over-returned order.
  appendResponseHeader("set-cookie", staged.filter(line => !isShared(line)));
});
