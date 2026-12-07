import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string | string[]): Arg => ({ arg, option });
const rsa = (algorithm: string, fn: Asset["function"] = "signature"): Asset => ({ family: "RSA", algorithm, key_bits: null, function: fn });
const ec = (parameters: string, bits: number): Asset => ({ family: "ECDSA", algorithm: `ECDSA ${parameters}`, parameters, key_bits: bits, function: "signature" });
const ed = (name: string, bits: number): Asset => ({ family: "EdDSA", algorithm: name, parameters: name, key_bits: bits, function: "signature" });
const kx = (name: string, bits: number): Asset => ({ family: name, algorithm: name, parameters: name, key_bits: bits, function: "key_exchange" });

/**
 * `alg` names authlib.jose registers (`jose/__init__.py:55-72`, `rfc7518/jws_algs.py:205-220`,
 * `rfc8037/jws_eddsa.py`, `rfc7518/jwe_algs.py:323-346`). No ML-DSA, ML-KEM or other post-quantum alg.
 * `none` is registered and deprecated; `JsonWebSignature()` rejects it unless it is in the
 * algorithms list, and the module-level `jwt` list does not include it.
 */
export const AUTHLIB_ALGS: AssetTable = {
  HS256: "symmetric",
  HS384: "symmetric",
  HS512: "symmetric",
  RS256: rsa("RSASSA-PKCS1-v1_5 with SHA-256"),
  RS384: rsa("RSASSA-PKCS1-v1_5 with SHA-384"),
  RS512: rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
  PS256: rsa("RSASSA-PSS with SHA-256"),
  PS384: rsa("RSASSA-PSS with SHA-384"),
  PS512: rsa("RSASSA-PSS with SHA-512"),
  ES256: ec("P-256", 256),
  ES256K: ec("secp256k1", 256),
  ES384: ec("P-384", 384),
  ES512: ec("P-521", 521),
  EdDSA: { family: "EdDSA", algorithm: "EdDSA", key_bits: null, function: "signature" },
  none: "symmetric",
  RSA1_5: rsa("RSAES-PKCS1-v1_5", "public_key_encryption"),
  "RSA-OAEP": rsa("RSA-OAEP", "public_key_encryption"),
  "RSA-OAEP-256": rsa("RSA-OAEP-256", "public_key_encryption"),
  "ECDH-ES": { family: "ECDH", algorithm: "ECDH-ES", key_bits: null, function: "key_exchange" },
  "ECDH-ES+A128KW": { family: "ECDH", algorithm: "ECDH-ES+A128KW", key_bits: null, function: "key_exchange" },
  "ECDH-ES+A192KW": { family: "ECDH", algorithm: "ECDH-ES+A192KW", key_bits: null, function: "key_exchange" },
  "ECDH-ES+A256KW": { family: "ECDH", algorithm: "ECDH-ES+A256KW", key_bits: null, function: "key_exchange" },
  dir: "symmetric",
  A128KW: "symmetric",
  A192KW: "symmetric",
  A256KW: "symmetric",
  A128GCMKW: "symmetric",
  A192GCMKW: "symmetric",
  A256GCMKW: "symmetric",
};

/** Curves `ECKey.generate_key` and `OKPKey.generate_key` accept (`ec_key.py:24-30`, `okp_key.py:21-31`). */
export const AUTHLIB_CURVES: AssetTable = {
  "P-256": ec("P-256", 256),
  "P-384": ec("P-384", 384),
  "P-521": ec("P-521", 521),
  secp256k1: ec("secp256k1", 256),
  Ed25519: ed("Ed25519", 256),
  Ed448: ed("Ed448", 448),
  X25519: kx("X25519", 256),
  X448: kx("X448", 448),
};

const P256 = AUTHLIB_CURVES["P-256"] as Asset;
const ED25519 = AUTHLIB_CURVES["Ed25519"] as Asset;
const RSA2048: Asset = { family: "RSA", algorithm: "RSA", key_bits: 2048, function: "other" };
const RSA_KEY: Asset = { family: "RSA", algorithm: "RSA", key_bits: null, function: "other" };
const RS256 = AUTHLIB_ALGS["RS256"] as Asset;
const HS256 = "symmetric" as const;

const ALG_REQUIRED = "alg is required in the header; missing alg raises MissingAlgorithmError (jws.py:269-271, jwe.py:703-705). No default";

const headerAlg = (arg: number, option: string): CryptoOp["algorithm"] => [
  { from: p(arg, [option, "alg"]), names: AUTHLIB_ALGS },
];

const jws = (api: string, header: string, payload: number): CryptoOp => ({
  api,
  operation: "jwt-sign",
  function: "signature",
  protocol: "JWS",
  algorithm: headerAlg(0, header),
  key: p(2, "key"),
  payload: p(payload, "payload"),
  note: ALG_REQUIRED,
});

const jwsVerify = (api: string): CryptoOp => ({
  api,
  operation: "jwt-verify",
  function: "signature",
  protocol: "JWS",
  algorithm: [{ fromKey: true }],
  key: p(1, "key"),
  note: "the header alg is checked against the algorithms list; JsonWebSignature() rejects deprecated algs, including none (jws.py:269-282)",
});

const signFn = (api: string, fallback: Asset | "symmetric", note: string): CryptoOp => ({
  api,
  operation: "jwt-sign",
  function: "signature",
  protocol: "JWT",
  algorithm: [
    { from: p(3, "alg"), names: AUTHLIB_ALGS },
    { absent: [p(3, "alg")], default: fallback, note },
  ],
  key: p(0, api.includes("private_key") ? "private_key" : "client_secret"),
  note: "signs via joserfc; the alg string is this library's (assertion.py:53-65)",
});

const SECURITY: LibrarySecurity = {
  library: { name: "authlib", ecosystem: "pypi", modules: ["authlib"], modeledFor: "1.x" },
  types: {
    "jose.JsonWebToken()": ["JsonWebToken"],
    "jose.rfc7519.jwt.JsonWebToken()": ["JsonWebToken"],
    "jose.JsonWebSignature()": ["JsonWebSignature"],
    "jose.rfc7515.jws.JsonWebSignature()": ["JsonWebSignature"],
    "jose.JsonWebEncryption()": ["JsonWebEncryption"],
    "jose.rfc7516.jwe.JsonWebEncryption()": ["JsonWebEncryption"],
    "oauth2.rfc7523.auth.ClientSecretJWT()": ["ClientSecretJWT"],
    "oauth2.rfc7523.ClientSecretJWT()": ["ClientSecretJWT"],
    "oauth2.rfc7523.auth.PrivateKeyJWT()": ["PrivateKeyJWT"],
    "oauth2.rfc7523.PrivateKeyJWT()": ["PrivateKeyJWT"],
    "oauth2.rfc7523.token.JWTBearerTokenGenerator()": ["JWTBearerTokenGenerator"],
    "oauth2.rfc7523.JWTBearerTokenGenerator()": ["JWTBearerTokenGenerator"],
    "oauth2.rfc9068.token.JWTBearerTokenGenerator()": ["JWTBearerTokenGenerator"],
    "oauth2.rfc9068.JWTBearerTokenGenerator()": ["JWTBearerTokenGenerator"],
  },
  crypto: [
    // authlib/jose/__init__.py exports jwt = JsonWebToken([...]).
    jws("jose.jwt.encode", "header", 1),
    jws("jose.JsonWebToken().encode", "header", 1),
    jws("jose.rfc7519.jwt.JsonWebToken().encode", "header", 1),
    ...["jose.jwt.decode", "jose.JsonWebToken().decode"].map((api): CryptoOp => ({
      api,
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      algorithm: [{ fromKey: true }],
      key: p(1, "key"),
      note: "verifies. The module-level jwt allows HS256/384/512, RS256/384/512, ES256, ES256K, ES384, ES512, PS256/384/512 and EdDSA (jose/__init__.py:55-72). An enc header decrypts instead",
    })),
    {
      api: "jose.rfc7519.jwt.JsonWebToken().decode",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      algorithm: [{ fromKey: true }],
      key: p(1, "key"),
      note: "same as jose.JsonWebToken().decode",
    },
    jws("jose.JsonWebSignature().serialize_compact", "protected", 1),
    jws("jose.JsonWebSignature().serialize", "header", 1),
    jws("jose.rfc7515.jws.JsonWebSignature().serialize_compact", "protected", 1),
    jws("jose.rfc7515.jws.JsonWebSignature().serialize", "header", 1),
    {
      api: "jose.JsonWebSignature().serialize_json",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWS",
      algorithm: [{ from: p(0, ["header_obj", "protected", "alg"]), names: AUTHLIB_ALGS }, { fromKey: true }],
      key: p(2, "key"),
      payload: p(1, "payload"),
      note: "alg is required in the protected header (jws.py:120)",
    },
    jwsVerify("jose.JsonWebSignature().deserialize_compact"),
    jwsVerify("jose.JsonWebSignature().deserialize"),
    jwsVerify("jose.JsonWebSignature().deserialize_json"),
    jwsVerify("jose.rfc7515.jws.JsonWebSignature().deserialize_compact"),
    jwsVerify("jose.rfc7515.jws.JsonWebSignature().deserialize"),
    {
      api: "jose.JsonWebEncryption().serialize_compact",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: headerAlg(0, "protected"),
      key: p(2, "key"),
      payload: p(1, "payload"),
      note: "alg and enc are both required (jwe.py:703-725). enc is symmetric. ECDH-ES is key agreement",
    },
    {
      api: "jose.JsonWebEncryption().serialize",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: headerAlg(0, "header"),
      key: p(2, "key"),
      payload: p(1, "payload"),
      note: ALG_REQUIRED,
    },
    {
      api: "jose.JsonWebEncryption().deserialize_compact",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: [{ fromKey: true }],
      key: p(1, "key"),
    },
    {
      api: "jose.JsonWebEncryption().deserialize",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: [{ fromKey: true }],
      key: p(1, "key"),
    },
    {
      api: "jose.JsonWebKey.generate_key",
      operation: "keygen",
      function: "other",
      algorithm: [
        { from: p(1, "crv_or_size"), names: AUTHLIB_CURVES },
        { from: p(0, "kty"), names: { RSA: RSA_KEY, oct: "symmetric" } },
      ],
      keySize: p(1, "crv_or_size"),
      note: "kty and crv_or_size are both required; no default (jwk.py:11). RSA size and EC/OKP curve are the second argument",
    },
    {
      api: "jose.rfc7517.jwk.JsonWebKey.generate_key",
      operation: "keygen",
      function: "other",
      algorithm: [
        { from: p(1, "crv_or_size"), names: AUTHLIB_CURVES },
        { from: p(0, "kty"), names: { RSA: RSA_KEY, oct: "symmetric" } },
      ],
      keySize: p(1, "crv_or_size"),
      note: "same as jose.JsonWebKey.generate_key",
    },
    { api: "jose.JsonWebKey.import_key", operation: "key-import", function: "other", algorithm: [{ fromKey: true }, { from: p(1, ["options", "kty"]), names: { RSA: RSA_KEY, EC: P256, OKP: ED25519, oct: "symmetric" } }], note: "a PEM, JWK or raw key; kty is read from the key when omitted (jwk.py:24-44)" },
    { api: "jose.JsonWebKey.import_key_set", operation: "key-import", function: "other", algorithm: [{ fromKey: true }], note: "a JWK Set (jwk.py:47)" },
    ...["jose.RSAKey", "jose.rfc7518.rsa_key.RSAKey"].map((api): CryptoOp => ({
      api: `${api}.generate_key`,
      operation: "keygen",
      function: "other",
      algorithm: [
        { absent: [p(0, "key_size")], default: RSA2048, note: "key_size defaults to 2048; public exponent is 65537 (rsa_key.py:90-98)" },
        { fixed: RSA_KEY },
      ],
      keySize: p(0, "key_size"),
    })),
    ...["jose.ECKey", "jose.rfc7518.ec_key.ECKey"].map((api): CryptoOp => ({
      api: `${api}.generate_key`,
      operation: "keygen",
      function: "signature",
      algorithm: [
        { from: p(0, "crv"), names: AUTHLIB_CURVES },
        { absent: [p(0, "crv")], default: P256, note: "crv defaults to P-256 (ec_key.py:99)" },
      ],
    })),
    ...["jose.OKPKey", "jose.rfc8037.okp_key.OKPKey"].map((api): CryptoOp => ({
      api: `${api}.generate_key`,
      operation: "keygen",
      function: "signature",
      algorithm: [
        { from: p(0, "crv"), names: AUTHLIB_CURVES },
        { absent: [p(0, "crv")], default: ED25519, note: "crv defaults to Ed25519 (okp_key.py:92). Ed448, X25519 and X448 are the other names" },
      ],
    })),
    ...["jose.OctKey", "jose.rfc7518.oct_key.OctKey"].map((api): CryptoOp => ({
      api: `${api}.generate_key`,
      operation: "keygen",
      scope: "symmetric",
      algorithm: [{ absent: [p(0, "key_size")], default: "symmetric", note: "key_size defaults to 256 bits (oct_key.py:118)" }],
      note: "an octet key, not public-key",
    })),
    ...["jose.RSAKey", "jose.ECKey", "jose.OKPKey"].map((api): CryptoOp => ({
      api: `${api}.import_key`,
      operation: "key-import",
      function: "other",
      algorithm: [{ fromKey: true }],
      note: "inherited from AsymmetricKey.import_key (asymmetric_key.py:162)",
    })),
    signFn("oauth2.rfc7523.assertion.client_secret_jwt_sign", HS256, "alg defaults to HS256 (assertion.py:57)"),
    signFn("oauth2.rfc7523.client_secret_jwt_sign", HS256, "alg defaults to HS256 (assertion.py:57)"),
    signFn("oauth2.rfc7523.assertion.private_key_jwt_sign", RS256, "alg defaults to RS256 (assertion.py:63)"),
    signFn("oauth2.rfc7523.private_key_jwt_sign", RS256, "alg defaults to RS256 (assertion.py:63)"),
    ...["oauth2.rfc7523.auth.ClientSecretJWT", "oauth2.rfc7523.ClientSecretJWT"].flatMap((api): CryptoOp[] => [
      {
        api,
        operation: "other",
        algorithm: [
          { from: p(3, "alg"), names: AUTHLIB_ALGS },
          { absent: [p(3, "alg")], default: HS256, note: "class attribute alg is HS256; alg=None keeps it (auth.py:38-45)" },
        ],
        note: "records the alg sign() uses",
      },
      {
        api: `${api}().sign`,
        operation: "jwt-sign",
        function: "signature",
        protocol: "JWT",
        algorithm: [{ fromMaker: true }, { absent: [p(3, "alg")], default: HS256, note: "class attribute alg is HS256 unless the constructor passes alg (auth.py:38-45,58)" }],
        note: "client_secret_jwt; HMAC",
      },
    ]),
    ...["oauth2.rfc7523.auth.PrivateKeyJWT", "oauth2.rfc7523.PrivateKeyJWT"].flatMap((api): CryptoOp[] => [
      {
        api,
        operation: "other",
        algorithm: [
          { from: p(3, "alg"), names: AUTHLIB_ALGS },
          { absent: [p(3, "alg")], default: RS256, note: "class attribute alg is RS256; the constructor is ClientSecretJWT.__init__ (auth.py:102)" },
        ],
        note: "records the alg sign() uses",
      },
      {
        api: `${api}().sign`,
        operation: "jwt-sign",
        function: "signature",
        protocol: "JWT",
        algorithm: [{ fromMaker: true }, { absent: [p(3, "alg")], default: RS256, note: "class attribute alg is RS256 unless the constructor passes alg (auth.py:102-115)" }],
      },
    ]),
    ...["oauth2.rfc7523.token.JWTBearerTokenGenerator", "oauth2.rfc7523.JWTBearerTokenGenerator"].flatMap((api): CryptoOp[] => [
      {
        api,
        operation: "other",
        algorithm: [
          { from: p(2, "alg"), names: AUTHLIB_ALGS },
          { absent: [p(2, "alg")], default: RS256, note: "alg defaults to RS256 (rfc7523/token.py:32)" },
        ],
      },
      {
        api: `${api}().generate`,
        operation: "jwt-sign",
        function: "signature",
        protocol: "JWT",
        algorithm: [{ fromMaker: true }, { absent: [p(2, "alg")], default: RS256, note: "constructor alg defaults to RS256; generate puts it in the header (rfc7523/token.py:32,84)" }],
        note: "signs via joserfc",
      },
    ]),
    ...["oauth2.rfc9068.token.JWTBearerTokenGenerator", "oauth2.rfc9068.JWTBearerTokenGenerator"].flatMap((api): CryptoOp[] => [
      {
        api,
        operation: "other",
        algorithm: [
          { from: p(1, "alg"), names: AUTHLIB_ALGS },
          { absent: [p(1, "alg")], default: RS256, note: "alg defaults to RS256 (rfc9068/token.py:37)" },
        ],
      },
      {
        api: `${api}().access_token_generator`,
        operation: "jwt-sign",
        function: "signature",
        protocol: "JWT",
        algorithm: [{ fromMaker: true }, { absent: [p(1, "alg")], default: RS256, note: "constructor alg defaults to RS256 (rfc9068/token.py:37,210)" }],
        note: "signs an at+jwt via joserfc",
      },
    ]),
    {
      api: "oidc.core.grants.util.generate_id_token",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        { from: p(5, "alg"), names: AUTHLIB_ALGS },
        { absent: [p(5, "alg")], default: RS256, note: "alg defaults to RS256 (util.py:94)" },
      ],
      key: p(2, "key"),
      payload: p(1, "user_info"),
    },
  ],
  guards: [
    "jose.JsonWebToken().decode",
    "jose.rfc7519.jwt.JsonWebToken().decode",
    "jose.JsonWebSignature().deserialize",
    "jose.JsonWebSignature().deserialize_compact",
    "jose.JsonWebSignature().deserialize_json",
    "jose.rfc7515.jws.JsonWebSignature().deserialize",
    "jose.rfc7515.jws.JsonWebSignature().deserialize_compact",
  ].map((api) => ({ api, as: "check" as const, proves: "authentication" as const, note: "raises BadSignatureError" })),
  inert: ["jose", "oauth1", "oauth2", "oidc", "integrations", "common", "consts"],
};

/**
 * authlib 1 (`import authlib`). `RSAKey.generate_key()` is 2048 bits, `ECKey.generate_key()` is
 * P-256, `OKPKey.generate_key()` is Ed25519. `jwt.encode` has no default alg. Client JWT signing
 * defaults to HS256 (`client_secret_jwt`) or RS256 (`private_key_jwt`, JWT bearer, ID tokens).
 * No post-quantum algorithm. `authlib.jose` is deprecated in 1.9 in favor of joserfc; these facts
 * are the 1.9 API.
 */
export function authlib() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default authlib;
