import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "express-jwt",
    ecosystem: "npm",
    modules: ["express-jwt"],
    modeledFor: "8.x",
  },
  guards: [
    {
      api: "expressjwt",
      as: "middleware",
      proves: "authentication",
      note: "authentication is required by default. credentialsRequired: false permits an absent token or unaccepted authorization scheme, not an invalid signature. OPTIONS preflight can bypass verification; onExpired may accept an expired token (dist/index.js:73-119,134-167)",
    },
  ],
  crypto: [
    {
      api: "expressjwt",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      algorithm: [{ from: { arg: 0, option: "algorithms" }, names: "jwa", list: true }],
      key: { arg: 0, option: "secret" },
      note: "no default: `algorithms` is required and must be an array, or expressjwt throws RangeError (dist/index.js:55-58). The list is passed to jsonwebtoken.verify (dist/index.js:134). The library generates no keys",
    },
  ],
  inert: ["UnauthorizedError"],
};

/**
 * express-jwt 8. Middleware that verifies a JWT with jsonwebtoken. `algorithms` is required; there is no
 * default algorithm.
 */
export function expressJwt() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default expressJwt;
