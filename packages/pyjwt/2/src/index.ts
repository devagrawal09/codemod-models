import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string | string[]): Arg => ({ arg, option });
const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });
const ec = (algorithm: string, parameters: string, key_bits: number): Asset => ({ family: "ECDSA", algorithm, parameters, key_bits, function: "signature" });

/**
 * The `alg` names PyJWT implements (`jwt/algorithms.py` `get_default_algorithms`, 142-172). `ES521`
 * is PyJWT's own name for ES512 (P-521). `EdDSA` is Ed25519 or Ed448, by the key. `none` and the
 * HMAC names are outside a public-key inventory.
 */
export const PYJWT_ALGORITHMS: AssetTable = {
  RS256: rsa("RSASSA-PKCS1-v1_5 with SHA-256"),
  RS384: rsa("RSASSA-PKCS1-v1_5 with SHA-384"),
  RS512: rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
  PS256: rsa("RSASSA-PSS with SHA-256"),
  PS384: rsa("RSASSA-PSS with SHA-384"),
  PS512: rsa("RSASSA-PSS with SHA-512"),
  ES256: ec("ECDSA P-256 with SHA-256", "P-256", 256),
  ES256K: ec("ECDSA secp256k1 with SHA-256", "secp256k1", 256),
  ES384: ec("ECDSA P-384 with SHA-384", "P-384", 384),
  ES512: ec("ECDSA P-521 with SHA-512", "P-521", 521),
  ES521: ec("ECDSA P-521 with SHA-512", "P-521", 521),
  EdDSA: { family: "EdDSA", algorithm: "EdDSA", key_bits: null, function: "signature" },
  HS256: "symmetric",
  HS384: "symmetric",
  HS512: "symmetric",
  none: "symmetric",
};

/** The signing calls: `encode(payload, key, algorithm="HS256", headers=None, ...)` (api_jwt.py:92, api_jws.py:123). */
const sign = (api: string): CryptoOp => ({
  api,
  operation: "jwt-sign",
  function: "signature",
  protocol: "JWT",
  algorithm: [
    { from: p(3, ["headers", "alg"]), names: PYJWT_ALGORITHMS },
    { from: p(2, "algorithm"), names: PYJWT_ALGORITHMS },
    { absent: [p(2, "algorithm"), p(3, ["headers", "alg"])], default: "symmetric", note: "no algorithm: PyJWT signs HS256 (api_jws.py:136-140), or with the algorithm of a PyJWK key" },
    { fromKey: true },
  ],
  key: p(1, "key"),
  payload: p(0, "payload"),
  note: "`headers[\"alg\"]` wins over `algorithm`; a PyJWK key brings its own algorithm",
});

/** The verifying calls: `decode(jwt, key="", algorithms=None, options=None, ...)` (api_jwt.py:176,305, api_jws.py:222,293). */
const verify = (api: string): CryptoOp => ({
  api,
  operation: "jwt-verify",
  function: "signature",
  protocol: "JWT",
  algorithm: [{ from: p(2, "algorithms"), names: PYJWT_ALGORITHMS, list: true }, { fromKey: true }],
  key: p(1, "key"),
  note: "`algorithms` is required while the signature is verified, unless the key is a PyJWK (api_jws.py:247-250)",
});

const RECEIVERS = ["", "PyJWT().", "api_jwt.PyJWT().", "api_jws.PyJWS().", "PyJWS()."];
const JWT_RECEIVERS = ["", "PyJWT().", "api_jwt.PyJWT()."];
const at = (receivers: string[], name: string) => receivers.map((r) => `${r}${name}`);

const SECURITY: LibrarySecurity = {
  library: { name: "pyjwt", ecosystem: "pypi", modules: ["jwt"], modeledFor: "2.x" },
  types: { "PyJWT()": ["PyJWT"], "PyJWS()": ["PyJWS"], "PyJWK()": ["PyJWK"], "PyJWKClient()": ["PyJWKClient"] },
  guards: [...at(RECEIVERS, "decode"), ...at(RECEIVERS, "decode_complete")].map((api) => ({ api, as: "check" as const, proves: "authentication" as const, note: "raises on a bad signature, an expired token or a claim mismatch" })),
  crypto: [
    ...[...at(RECEIVERS, "encode")].map(sign),
    ...[...at(RECEIVERS, "decode"), ...at(RECEIVERS, "decode_complete")].map(verify),
    { api: "PyJWK", operation: "key-import", function: "signature", protocol: "JWK", algorithm: [{ from: p(1, "algorithm"), names: PYJWT_ALGORITHMS }, { fromKey: true }], note: "no algorithm: the JWK's `alg`, else its `kty`/`crv` (EC P-256 is ES256, RSA is RS256, OKP is EdDSA) (api_jwk.py:20-88)" },
    ...["PyJWK.from_dict", "PyJWK.from_json", "PyJWKSet", "PyJWKSet.from_dict", "PyJWKSet.from_json"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", protocol: "JWK", algorithm: [{ fromKey: true }], note: "the JWK data decides" })),
    ...["get_signing_key", "get_signing_key_from_jwt", "get_signing_keys", "get_jwk_set"].map((m): CryptoOp => ({ api: `PyJWKClient().${m}`, operation: "key-import", function: "signature", protocol: "JWK", note: "keys fetched from the JWKS endpoint at run time: the issuer decides" })),
    { api: "get_unverified_header", operation: "other", scope: "symmetric", note: "reads the header; no cryptography" },
    { api: "api_jws.get_unverified_header", operation: "other", scope: "symmetric", note: "reads the header; no cryptography" },
  ],
  switches: [...at(JWT_RECEIVERS, "decode"), ...at(JWT_RECEIVERS, "decode_complete"), ...at(["api_jws.PyJWS().", "PyJWS()."], "decode"), ...at(["api_jws.PyJWS().", "PyJWS()."], "decode_complete")].map((api) => ({
    api,
    arg: p(3, ["options", "verify_signature"]),
    concern: "jwt-verify" as const,
    unsafe: [false],
    note: "options={\"verify_signature\": False} skips the signature; the claim checks then default off too (api_jwt.py:75-89)",
  })),
  inert: ["PyJWKClient", "register_algorithm", "unregister_algorithm", "get_algorithm_by_name", "exceptions", "DecodeError", "ExpiredSignatureError", "ImmatureSignatureError", "InvalidAlgorithmError", "InvalidAudienceError", "InvalidIssuedAtError", "InvalidIssuerError", "InvalidKeyError", "InvalidSignatureError", "InvalidTokenError", "MissingRequiredClaimError", "PyJWKClientConnectionError", "PyJWKClientError", "PyJWKError", "PyJWKSetError", "PyJWTError", "InsecureKeyLengthWarning"],
};

/**
 * PyJWT 2 (`import jwt`). `jwt.encode(payload, key, algorithm=...)` signs; with no algorithm (and no
 * `alg` header, no PyJWK key) it signs HS256. `jwt.decode(token, key, algorithms=[...])` verifies
 * and raises on a bad token; `options={"verify_signature": False}` turns verification off.
 */
export function pyjwt() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pyjwt;
