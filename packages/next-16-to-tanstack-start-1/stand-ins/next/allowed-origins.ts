// next.config's serverActions.allowedOrigins, checked as Next.js checks them. Written by the Next.js to
// TanStack Start codemod; src/start/next-page-request.ts uses it for the server functions' CSRF check.

/** Next.js's wildcard host match (csrf-protection.ts): `*` is one label; `**`, as the leftmost label only, is one or more. */
export function matchWildcardDomain(domain: string, pattern: string): boolean {
  const domainParts = domain.split(".");
  const patternParts = pattern.split(".");
  if (patternParts.length < 1 || domainParts.length < patternParts.length) return false;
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
      default:
        if (domainPart !== patternPart) return false;
    }
  }
  return domainParts.length === 0;
}

/** Whether an Origin header names a host next.config's allowedOrigins lets call server actions. */
export function isAllowedOrigin(origin: string | null, allowed: readonly string[]): boolean {
  if (!origin || !allowed.length) return false;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  return allowed.some((pattern) => pattern === host || matchWildcardDomain(host, pattern));
}
