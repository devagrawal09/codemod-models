import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const ABSENT = "no `algorithms` option: passport-jwt copies `options.algorithms` onto the verify options even when it is absent (lib/strategy.js:63-67). At authentication, jsonwebtoken 9 chooses the allow-list from the key type: HS* for a secret, RS* and, where supported, PS* for RSA, ES* for EC (jsonwebtoken 9.0.3 verify.js:11-19,132-141)";

const SECURITY: LibrarySecurity = {
  library: {
    name: "passport-jwt",
    ecosystem: "npm",
    modules: ["passport-jwt"],
    modeledFor: "4.x",
  },
  crypto: [
    {
      api: "Strategy",
      operation: "other",
      function: "signature",
      protocol: "JWT",
      algorithm: [{ from: { arg: 0, option: "algorithms" }, names: "jwa", list: true }],
      key: { arg: 0, option: "secretOrKey" },
      note: `configures future verification, but does not verify a request itself. ${ABSENT}`,
    },
    {
      api: "Strategy().authenticate",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      note: "extracts a token, asks the configured key provider for the key, calls jsonwebtoken.verify, then calls the application's verify callback before success (lib/strategy.js:93-124; lib/verify_jwt.js:3-4)",
    },
  ],
  inert: ["ExtractJwt", "ExtractJwt.fromAuthHeaderAsBearerToken", "ExtractJwt.fromHeader", "ExtractJwt.fromBodyField", "ExtractJwt.fromUrlQueryParameter"],
};

/**
 * passport-jwt 4. `JwtStrategy` verifies with jsonwebtoken. The `algorithms` option is the allow-list;
 * with none, jsonwebtoken's key-type default applies. The library signs nothing and generates no keys.
 */
export function passportJwt() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default passportJwt;
