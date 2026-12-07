import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const ABSENT = "no `algorithms` option: passport-jwt copies `options.algorithms` onto the verify options even when it is absent (lib/strategy.js:63-67) and calls `jsonwebtoken.verify` (lib/verify_jwt.js:3-4). jsonwebtoken 9 (package.json dependency `^9.0.0`) then picks the allow-list from the key type: HS* for a secret, RS*/PS* for RSA, ES* for EC (jsonwebtoken 9.0.3 verify.js:132-141, as recorded by jsonwebtoken-9)";

const SECURITY: LibrarySecurity = {
  library: {
    name: "passport-jwt",
    ecosystem: "npm",
    modules: ["passport-jwt"],
    modeledFor: "4.x",
  },
  guards: [
    {
      api: "Strategy",
      as: "check",
      proves: "authentication",
      note: "fails the request when jsonwebtoken.verify rejects the token (lib/strategy.js:104)",
    },
  ],
  crypto: [
    {
      api: "Strategy",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      algorithm: [{ from: { arg: 0, option: "algorithms" }, names: "jwa", list: true }],
      key: { arg: 0, option: "secretOrKey" },
      note: ABSENT,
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
