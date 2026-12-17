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

/** An entry's host and port, as `host[:port]` or `[ipv6][:port]` split them; port undefined when there's none. */
function splitEntry(entry: string): { host: string; port: string | undefined; ipv6: boolean } {
  const bracketed = /^(\[[^\]]*\])(?::(.*))?$/.exec(entry);
  if (bracketed) return { host: bracketed[1] ?? entry, port: bracketed[2], ipv6: true };
  const at = entry.lastIndexOf(":");
  return at < 0 || entry.indexOf(":") !== at ? { host: entry, port: undefined, ipv6: false } : { host: entry.slice(0, at), port: entry.slice(at + 1), ipv6: false };
}

/**
 * Why an allow-list entry isn't a host pattern at all (a URL was pasted: a scheme, path, query, fragment,
 * credentials, whitespace, or a port that isn't 1 to 65535), or null. Everything else is matched exactly as Next.js
 * matches it (matchWildcardDomain), as written: trailing dots, underscores, `a*b` labels and Unicode included.
 */
function notAHostPattern(entry: unknown): string | null {
  if (typeof entry !== "string") return "isn't a string";
  if (/\s/.test(entry)) return "has whitespace";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(entry)) return "has a scheme (write the host only, as app.example.com)";
  if (entry.includes("/")) return "has a path (write the host only, as app.example.com)";
  if (/[?#]/.test(entry)) return "has a query or fragment (write the host only, as app.example.com)";
  if (entry.includes("@")) return "has credentials (write the host only, as app.example.com)";
  const { port } = splitEntry(entry);
  if (port !== undefined && !(/^\d+$/.test(port) && Number(port) >= 1 && Number(port) <= 65535)) return `has a port that isn't a number from 1 to 65535 (${JSON.stringify(port)})`;
  return null;
}

/**
 * Why an entry that is a host pattern can never equal a browser's Origin host (so it's inert), with what was
 * probably meant, or null. Only a warning: Next.js accepts these too, and they add no origin.
 */
function neverMatches(entry: string): string | null {
  if (entry === "") return "is empty, which Next.js never matches";
  if (entry === "*" || entry === "**") return "is a lone wildcard, which Next.js never matches";
  const { host, port, ipv6 } = splitEntry(entry);
  if (port !== undefined && port !== String(Number(port))) return `has a zero-padded port; did you mean ${host}:${Number(port)}?`;
  if (host.includes("*")) return null;
  let canonical: string;
  try {
    canonical = new URL(`http://${host}`).hostname;
  } catch {
    return ipv6 ? "isn't a valid IPv6 literal" : `isn't a host a browser can have`;
  }
  const written = host.replace(/[A-Z]/g, (c) => c.toLowerCase());
  if (canonical !== written) return `can't match any browser origin, which would spell it ${canonical}; did you mean ${canonical}${port ? `:${port}` : ""}?`;
  return null;
}

/**
 * The app's list of other origins (src/start/allowed-origins.ts), checked and frozen. An entry that isn't a host
 * pattern at all throws, named (vite.config imports the list, so that fails the build); one that can never equal a
 * browser's Origin warns, named. The entries are kept as written and matched as Next.js matches them. The array is
 * a frozen copy: code elsewhere in the server can't add to it.
 */
export function checkedOrigins(entries: readonly unknown[]): readonly string[] {
  const checked = entries.map((entry, index) => {
    const why = notAHostPattern(entry);
    if (why) throw new Error(`src/start/allowed-origins.ts: entry ${index + 1} (${JSON.stringify(entry)}) ${why}`);
    const inert = neverMatches(entry as string);
    if (inert) console.warn(`src/start/allowed-origins.ts: entry ${index + 1} (${JSON.stringify(entry)}) ${inert}`);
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
