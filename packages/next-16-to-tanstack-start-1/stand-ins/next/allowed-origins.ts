// next.config's experimental.serverActions.allowedOrigins, checked as Next.js checks them. Written by the
// Next.js to TanStack Start codemod; src/start/next-page-request.ts uses it for the server functions' CSRF
// check. matchWildcardDomain and isCsrfOriginAllowed mirror Next.js 16.2.0's
// next/dist/server/app-render/csrf-protection.js branch for branch (tests/stand-ins.test.ts compares them with
// the installed Next.js on a table); originHostOf mirrors how next/dist/server/app-render/action-handler.js
// turns the Origin header into the host it checks.

export function matchWildcardDomain(domain: string, pattern: string): boolean {
  // DNS names are case-insensitive per RFC 1035. ASCII-only toLowerCase, as Next.js does.
  const normalizedDomain = domain.replace(/[A-Z]/g, (c) => c.toLowerCase());
  const normalizedPattern = pattern.replace(/[A-Z]/g, (c) => c.toLowerCase());
  const domainParts = normalizedDomain.split(".");
  const patternParts = normalizedPattern.split(".");
  if (patternParts.length < 1) return false;
  if (domainParts.length < patternParts.length) return false;
  // A lone wildcard ('*' or '**') would match any host: Next.js refuses it.
  if (patternParts.length === 1 && (patternParts[0] === "*" || patternParts[0] === "**")) return false;
  while (patternParts.length) {
    const patternPart = patternParts.pop();
    const domainPart = domainParts.pop();
    switch (patternPart) {
      case "":
        return false;
      case "*":
        if (domainPart) continue;
        return false;
      case "**":
        if (patternParts.length > 0) return false;
        return domainPart !== undefined;
      case undefined:
      default:
        if (domainPart !== patternPart) return false;
    }
  }
  return domainParts.length === 0;
}

export function isCsrfOriginAllowed(originDomain: string, allowedOrigins: readonly string[] = []): boolean {
  const normalizedOrigin = originDomain.replace(/[A-Z]/g, (c) => c.toLowerCase());
  return allowedOrigins.some((allowedOrigin) => {
    if (!allowedOrigin) return false;
    const normalizedAllowed = allowedOrigin.replace(/[A-Z]/g, (c) => c.toLowerCase());
    return normalizedAllowed === normalizedOrigin || matchWildcardDomain(originDomain, allowedOrigin);
  });
}

/** The host Next.js checks for an Origin header: "null" stays "null"; a value that isn't a URL is refused (null). */
export function originHostOf(origin: string): string | null {
  if (origin === "null") return "null";
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

/**
 * The app's list of other origins (src/start/allowed-origins.ts), checked and frozen: every entry a host pattern
 * that can match a host as matchWildcardDomain reads it (no scheme, path, credentials or spaces; no empty label;
 * `**` only as the first label; not a lone `*` or `**`). An entry that could never match throws, named, so a typo
 * fails the server's start instead of silently refusing that origin. The array is a frozen copy: code elsewhere in
 * the server can't add to it.
 */
export function checkedOrigins(entries: readonly unknown[]): readonly string[] {
  const checked = entries.map((entry, index) => {
    const why =
      typeof entry !== "string" ? "isn't a string"
      : entry === "" ? "is empty"
      : /[\s/@]/.test(entry) ? "has a scheme, path, credentials or a space (write the host only, as app.example.com)"
      : entry === "*" || entry === "**" ? "is a lone wildcard, which Next.js never matches"
      : entry.split(".").some((label) => label === "") ? "has an empty label"
      : entry.split(".").slice(1).includes("**") ? "has ** after the first label, which never matches"
      : null;
    if (why) throw new Error(`src/start/allowed-origins.ts: entry ${index + 1} (${JSON.stringify(entry)}) ${why}`);
    return entry as string;
  });
  return Object.freeze(checked);
}

/** Whether an Origin header names a host next.config's allowedOrigins lets call server actions. */
export function isAllowedOrigin(origin: string | null, allowed: readonly string[]): boolean {
  if (!origin || !allowed.length) return false;
  const host = originHostOf(origin);
  return host !== null && isCsrfOriginAllowed(host, allowed);
}
