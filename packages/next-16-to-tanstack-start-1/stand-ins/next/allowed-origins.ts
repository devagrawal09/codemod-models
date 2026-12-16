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
 * Why an allow-list entry could never match an Origin's host as matchWildcardDomain reads it, or null when it can.
 * An entry is a host and an optional `:port` (digits, 1 to 65535). The host is either an IPv6 literal in brackets,
 * matched exactly, or dot-separated labels, each a DNS label (letters, digits and inner hyphens, at most 63
 * characters; IDNs in their punycode form, `xn--…`, which is how a browser's Origin spells them), a whole `*`, or a
 * leading `**`.
 */
function entryProblem(entry: unknown): string | null {
  if (typeof entry !== "string") return "isn't a string";
  if (entry === "") return "is empty";
  if (/\s/.test(entry)) return "has a space";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(entry) || entry.includes("/")) return "has a scheme or a path (write the host only, as app.example.com)";
  if (entry.includes("@")) return "has credentials (write the host only, as app.example.com)";
  if (/[?#]/.test(entry)) return "has a query or fragment (write the host only, as app.example.com)";
  const ipv6 = /^\[([^\]]*)\](?::(.*))?$/.exec(entry);
  const [host, port] = ipv6 ? [`[${ipv6[1]}]`, ipv6[2]] : (() => {
    const at = entry.lastIndexOf(":");
    return at < 0 ? [entry, undefined] : [entry.slice(0, at), entry.slice(at + 1)];
  })();
  if (port !== undefined && !(/^\d{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535)) return `has a port that isn't a number from 1 to 65535 (${JSON.stringify(port)})`;
  if (ipv6) {
    try {
      if (new URL(`http://${host}`).host !== host.toLowerCase()) return "isn't an IPv6 literal as a browser's Origin writes it (compressed, lowercase)";
    } catch {
      return "isn't a valid IPv6 literal";
    }
    return null;
  }
  if (host === "*" || host === "**") return "is a lone wildcard, which Next.js never matches";
  const labels = host.split(".");
  for (const [index, label] of labels.entries()) {
    if (label === "") return "has an empty label";
    if (label === "**") {
      if (index !== 0) return "has ** after the first label, which never matches";
      continue;
    }
    if (label === "*") continue;
    if (label.includes("*")) return `has a partial wildcard label (${JSON.stringify(label)}): a label is a whole * or **, or a name`;
    if (/[^\x00-\x7f]/.test(label)) return `has a non-ASCII label (${JSON.stringify(label)}): write the IDN in its punycode form (xn--…), as browsers send it`;
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label)) return `has a label that isn't a host name label (${JSON.stringify(label)})`;
  }
  return null;
}

/**
 * The app's list of other origins (src/start/allowed-origins.ts), checked and frozen: every entry one that can
 * match (entryProblem). An entry that could never match throws, named, so a typo fails the build (vite.config
 * imports the list) instead of silently refusing that origin. The array is a frozen copy: code elsewhere in the
 * server can't add to it.
 */
export function checkedOrigins(entries: readonly unknown[]): readonly string[] {
  const checked = entries.map((entry, index) => {
    const why = entryProblem(entry);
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
