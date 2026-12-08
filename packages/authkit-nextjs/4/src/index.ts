import type { Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/** Fixed allow-list passed to jose `jwtVerify` (`src/session.ts:726-735`). Not a caller option. */
const ALLOWED: Asset = {
  family: "unknown",
  algorithm: "RS256, ES256, ES384, ES512 or EdDSA",
  parameters: "RS256, ES256, ES384, ES512, EdDSA",
  key_bits: null,
  function: "signature",
};

const ALLOWED_NOTE = "the library allow-list, not a caller option: jwtVerify(accessToken, JWKS(), { algorithms: ['RS256', 'ES256', 'ES384', 'ES512', 'EdDSA'] }) (src/session.ts:726-735). none, HS*, PS* and RS384/RS512 are rejected. ML-DSA is omitted (session.ts:727). The token's alg and the WorkOS JWKS key decide which of the five it is. No key generation";

const verifies = (api: string, why: string): CryptoOp => ({
  api,
  operation: "jwt-verify",
  function: "signature",
  protocol: "JWT",
  algorithm: [{ fixed: ALLOWED }],
  note: `${why}. ${ALLOWED_NOTE}`,
});

const SECURITY: LibrarySecurity = {
  library: {
    name: "@workos-inc/authkit-nextjs",
    ecosystem: "npm",
    modules: ["@workos-inc/authkit-nextjs"],
    modeledFor: "4.x",
  },
  crypto: [
    verifies("authkit", "calls updateSession, which verifyAccessToken's the cookie (session.ts:31, 266)"),
    verifies("authkitMiddleware", "alias of authkitProxy (middleware.ts:27-28)"),
    verifies("authkitProxy", "calls updateSessionMiddleware (middleware.ts:15), which verifyAccessToken's the cookie (session.ts:266)"),
    verifies("refreshSession", "encryptRefreshedSession -> encryptSession -> assertValidAccessToken (session.ts:530, 120-125, 105-106)"),
    verifies("handleAuth", "setSessionCookie -> encryptSession -> assertValidAccessToken (session.ts:983-988, 105-106)"),
    verifies("saveSession", "setSessionCookie -> encryptSession -> assertValidAccessToken (session.ts:965-974, 105-106)"),
    verifies("switchToOrganization", "calls refreshSession for the target organization (auth.ts:128-138)"),
    {
      api: "withAuth",
      operation: "other",
      scope: "symmetric",
      note: "unseals the middleware session header and calls decodeJwt; it does not verify the JWT signature itself (4.3.0 src/session.ts:529–566,636–651; 4.6.4 src/session.ts:673)",
    },
    {
      api: "getTokenClaims",
      operation: "other",
      scope: "symmetric",
      note: "decodeJwt only, no signature check (session.ts:613-621, src/jwt.ts)",
    },
  ],
  inert: [
    "getSignInUrl",
    "getSignUpUrl",
    "signOut",
    "getWorkOS",
    "checkRecentAuth",
    "AuthKitError",
    "CallbackError",
    "TokenRefreshError",
  ],
};

/**
 * @workos-inc/authkit-nextjs 4. Session access tokens are verified with jose against a fixed allow-list
 * (RS256, ES256, ES384, ES512, EdDSA). The library generates no keys.
 */
export function authkitNextjs() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default authkitNextjs;
