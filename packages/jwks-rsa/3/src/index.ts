import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const KEYS =
  "the key set is fetched from `jwksUri` at run time: its key types and sizes are not in code. jwks-rsa keeps JWKs with `use` \"sig\" or none and `kty` RSA, EC or OKP (src/utils.js:40-42); a key's algorithm is its `alg`, else RS256 for RSA, ES256/ES384/ES512 for P-256/P-384/P-521, ES256K for secp256k1, EdDSA for Ed25519/Ed448 (src/utils.js:4-35)";

const PROVIDER =
  "a secret provider for a JWT verifier, backed by a JWKS client: it serves a key only for a token header `alg` in RS256/384/512, PS256/384/512, ES256/384/512, ES256K, EdDSA (src/integrations/config.js:1-13; never HS*); the key set is fetched at run time, so key types and sizes are not in code";

const jwks = (api: string, note = KEYS): CryptoOp => ({ api, operation: "key-import", function: "signature", protocol: "JWKS", note });
const exported = (api: string): CryptoOp => ({ api, operation: "key-export", function: "other", protocol: "JWKS", note: "the PEM of a fetched JWKS key: the key set decides its type" });

const client = (made: string): CryptoOp[] => [
  jwks(made),
  jwks(`${made}().getSigningKey`),
  jwks(`${made}().getSigningKeys`),
  jwks(`${made}().getKeys`),
  exported(`${made}().getSigningKey().getPublicKey`),
];

const SECURITY: LibrarySecurity = {
  library: {
    name: "jwks-rsa",
    ecosystem: "npm",
    modules: ["jwks-rsa"],
    modeledFor: "3.x",
  },
  crypto: [
    ...client("default"),
    ...client("JwksClient"),
    ...["expressJwtSecret", "passportJwtSecret", "hapiJwt2Key", "hapiJwt2KeyAsync", "koaJwtSecret"].map((api) => jwks(api, PROVIDER)),
  ],
  inert: ["ArgumentError", "JwksError", "JwksRateLimitError", "SigningKeyNotFoundError"],
};

/**
 * jwks-rsa. `jwksClient({ jwksUri })` and `new JwksClient(options)` fetch a JSON Web Key Set; `getSigningKey(kid)`
 * returns one of its RSA, EC or OKP keys. The key set decides every algorithm; the framework helpers
 * (`expressJwtSecret`, ...) serve keys only for asymmetric token algorithms.
 */
export function jwksRsa() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default jwksRsa;
