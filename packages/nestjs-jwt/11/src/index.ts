import type { AlgorithmRule, LibrarySecurity } from "@codemod-models/security-facts-1";

/** The default sign algorithm a `JwtModuleOptions` object sets: `signOptions.header.alg`, then `signOptions.algorithm`. */
const MODULE_SIGN_ALG: AlgorithmRule[] = [
  { from: { arg: 0, option: ["signOptions", "header", "alg"] }, names: "jwa" },
  { from: { arg: 0, option: ["signOptions", "algorithm"] }, names: "jwa" },
  {
    absent: [{ arg: 0, option: ["signOptions", "header", "alg"] }, { arg: 0, option: ["signOptions", "algorithm"] }],
    default: "symmetric",
    note: "no signOptions.algorithm and no signOptions.header.alg: jsonwebtoken signs HS256 (sign.js:97-101)",
  },
];

const NO_DEFAULT_SIGN = "no signOptions.algorithm here: a call that sets none signs with jsonwebtoken's default, HS256 (symmetric), and an asymmetric key is then rejected";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@nestjs/jwt",
    ecosystem: "npm",
    modules: [
      "@nestjs/jwt"
    ],
    modeledFor: "11.x"
  },
  types: {
    "JwtService()": [
      "JwtService"
    ]
  },
  guards: [
    {
      api: "JwtService().verify",
      as: "check",
      proves: "authentication",
      note: "throws JsonWebTokenError, TokenExpiredError or NotBeforeError on an invalid token"
    },
    {
      api: "JwtService().verifyAsync",
      as: "check",
      proves: "authentication",
      note: "rejects with JsonWebTokenError, TokenExpiredError or NotBeforeError on an invalid token"
    }
  ],
  crypto: [
    {
      api: "JwtModule.register",
      operation: "other",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        ...MODULE_SIGN_ALG,
        { from: { arg: 0, option: ["verifyOptions", "algorithms"] }, names: "jwa", list: true }
      ],
      note: `the module's defaults for every JwtService it provides; ${NO_DEFAULT_SIGN}`
    },
    {
      api: "JwtModule.registerAsync",
      operation: "other",
      function: "signature",
      protocol: "JWT",
      note: "the options come from useFactory, useClass or useExisting at run time; a call that sets no algorithm signs HS256 (jsonwebtoken's default)"
    },
    {
      api: "JwtService",
      operation: "other",
      function: "signature",
      protocol: "JWT",
      algorithm: MODULE_SIGN_ALG,
      note: `the service's defaults (new JwtService(options)); ${NO_DEFAULT_SIGN}`
    },
    {
      api: "JwtService().sign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        { from: { arg: 1, option: ["header", "alg"] }, names: "jwa" },
        { from: { arg: 1, option: "algorithm" }, names: "jwa" },
        { fromMaker: true }
      ],
      payload: 0,
      note: "no algorithm at the call: sign() merges call options over this.options.signOptions (jwt.service.js:26-41,82-93). Those options are injected as JWT_MODULE_OPTIONS (jwt.service.js:117-121), not visible from JwtModule.register. This call does not take HS256 from here"
    },
    {
      api: "JwtService().signAsync",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        { from: { arg: 1, option: ["header", "alg"] }, names: "jwa" },
        { from: { arg: 1, option: "algorithm" }, names: "jwa" },
        { fromMaker: true }
      ],
      payload: 0,
      note: "no algorithm at the call: signAsync() merges call options over this.options.signOptions (jwt.service.js:43-56,82-93), injected as JWT_MODULE_OPTIONS. This call does not take HS256 from here"
    },
    {
      api: "JwtService().verify",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        { from: { arg: 1, option: "algorithms" }, names: "jwa", list: true },
        { fromKey: true }
      ],
      key: { arg: 1, option: "publicKey" },
      note: "no algorithms at the call: the module's verifyOptions apply; with none there either, jsonwebtoken picks the allow-list from the key type (HS* for a secret, RS*/PS* for RSA, ES* for EC)"
    },
    {
      api: "JwtService().verifyAsync",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        { from: { arg: 1, option: "algorithms" }, names: "jwa", list: true },
        { fromKey: true }
      ],
      key: { arg: 1, option: "publicKey" },
      note: "no algorithms at the call: the module's verifyOptions apply; with none there either, jsonwebtoken picks the allow-list from the key type (HS* for a secret, RS*/PS* for RSA, ES* for EC)"
    },
    {
      api: "JwtService().decode",
      operation: "other",
      scope: "symmetric",
      note: "decode does no cryptography"
    }
  ],
  inert: [
    "JsonWebTokenError",
    "TokenExpiredError",
    "NotBeforeError",
    "WrongSecretProviderError"
  ]
};

/**
 * @nestjs/jwt. `JwtService` signs and verifies JSON Web Tokens with jsonwebtoken; the options of each call are
 * merged over the module's `signOptions` / `verifyOptions` (`JwtModule.register`, `new JwtService(options)`).
 * `verify` and `verifyAsync` reject an invalid token. Without an algorithm anywhere, tokens are signed HS256.
 */
export function nestjsJwt() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nestjsJwt;
