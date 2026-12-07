import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "jwt-decode",
    ecosystem: "npm",
    modules: [
      "jwt-decode"
    ],
    modeledFor: "4.x"
  },
  crypto: [
    {
      api: "jwtDecode",
      operation: "other",
      scope: "symmetric",
      note: "reads a token without verifying it"
    }
  ],
  inert: [
    "InvalidTokenError"
  ]
};

/**
 * jwt-decode 4. `jwtDecode(token)` base64url-decodes a token and parses its JSON; `jwtDecode(token, { header: true })`
 * returns the header. It checks no signature, expiry or issuer: it throws `InvalidTokenError` only on a malformed
 * token. It is not a guard, and it does no cryptography.
 */
export function jwtDecode() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default jwtDecode;
