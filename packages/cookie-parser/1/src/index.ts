import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "cookie-parser",
    ecosystem: "npm",
    modules: [
      "cookie-parser"
    ],
    modeledFor: "1.x"
  },
  inert: [
    "default",
    "signedCookie",
    "signedCookies",
    "JSONCookie",
    "JSONCookies"
  ]
};

/**
 * cookie-parser. `cookieParser(secret)` returns middleware that fills `req.cookies` and `req.signedCookies` and lets
 * every request through.
 */
export function cookieParser() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default cookieParser;
