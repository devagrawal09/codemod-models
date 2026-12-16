import { isNotFound, isRedirect, notFound, redirect } from "@tanstack/react-router";

// React Flight redacts Error messages and serializes only onError's digest in
// production. Use that channel for Next navigation, not for exception details.
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
const REDIRECT = "NEXT_TO_START_REDIRECT;";

type Target = { href?: string; to?: string; params?: Record<string, string> };

export function flightRedirectTarget(options: unknown): Target {
  if (!options || typeof options !== "object") return {};
  const { href, to, params } = options as { href?: unknown; to?: unknown; params?: unknown };
  return {
    href: typeof href === "string" ? href : undefined,
    to: typeof to === "string" ? to : undefined,
    params: params && typeof params === "object"
      ? Object.fromEntries(Object.entries(params).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
      : undefined,
  };
}

export function flightErrorDigest(error: unknown): string | undefined {
  if (isNotFound(error)) return NOT_FOUND;
  if (isRedirect(error) && (error.status === 307 || error.status === 308)) {
    // Native codemod output uses to + params when the target route is known;
    // the next/navigation stand-in instead uses href.
    const target = flightRedirectTarget(error.options);
    target.href = error.headers.get("Location") ?? target.href;
    if (target.href || target.to) return REDIRECT + JSON.stringify({ ...target, statusCode: error.status });
  }
  return undefined;
}

export function restoreFlightControl(error: unknown): unknown {
  if (isRedirect(error) || isNotFound(error)) return error;
  if (!(error instanceof Error) || !("digest" in error) || typeof error.digest !== "string") return error;
  if (error.digest === NOT_FOUND) return notFound();
  if (!error.digest.startsWith(REDIRECT)) return error;
  let decoded: unknown;
  try { decoded = JSON.parse(error.digest.slice(REDIRECT.length)); } catch { return error; }
  if (!decoded || typeof decoded !== "object" || !("statusCode" in decoded)) return error;
  if (decoded.statusCode !== 307 && decoded.statusCode !== 308) return error;
  const target = flightRedirectTarget(decoded);
  if (target.href || target.to) return redirect({ ...target, statusCode: decoded.statusCode } as Parameters<typeof redirect>[0]);
  return error;
}
