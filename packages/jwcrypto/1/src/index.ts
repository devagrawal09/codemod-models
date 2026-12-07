import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const kw = (option: string): Arg => ({ arg: -1, option });
const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });
const ec = (parameters: string, bits: number): Asset => ({ family: "ECDSA", algorithm: `ECDSA ${parameters}`, parameters, key_bits: bits, function: "signature" });
const mldsa = (n: string): Asset => ({ family: "ML-DSA", algorithm: `ML-DSA-${n}`, parameters: `ML-DSA-${n}`, key_bits: null, function: "signature" });

/** `jwa.py` algorithm `name`s, including ML-DSA when cryptography exports it (`jwa.py:1010-1037`, `jws.py:46-48`). */
export const JWCRYPTO_ALGS: AssetTable = {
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
  Ed25519: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
  Ed448: { family: "EdDSA", algorithm: "Ed448", parameters: "Ed448", key_bits: 448, function: "signature" },
  "ML-DSA-44": mldsa("44"),
  "ML-DSA-65": mldsa("65"),
  "ML-DSA-87": mldsa("87"),
  HS256: "symmetric",
  HS384: "symmetric",
  HS512: "symmetric",
  none: "symmetric",
  RSA1_5: { family: "RSA", algorithm: "RSAES-PKCS1-v1_5", key_bits: null, function: "public_key_encryption" },
  "RSA-OAEP": { family: "RSA", algorithm: "RSA-OAEP", key_bits: null, function: "public_key_encryption" },
  "RSA-OAEP-256": { family: "RSA", algorithm: "RSA-OAEP-256", key_bits: null, function: "public_key_encryption" },
  "ECDH-ES": { family: "ECDH", algorithm: "ECDH-ES", key_bits: null, function: "key_exchange" },
  dir: "symmetric",
};

export const JWCRYPTO_CURVES: AssetTable = {
  "P-256": ec("P-256", 256),
  "P-384": ec("P-384", 384),
  "P-521": ec("P-521", 521),
  secp256k1: ec("secp256k1", 256),
  Ed25519: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
  Ed448: { family: "EdDSA", algorithm: "Ed448", parameters: "Ed448", key_bits: 448, function: "signature" },
  X25519: { family: "X25519", algorithm: "X25519", parameters: "X25519", key_bits: 256, function: "key_exchange" },
  X448: { family: "X448", algorithm: "X448", parameters: "X448", key_bits: 448, function: "key_exchange" },
};

const P256 = JWCRYPTO_CURVES["P-256"] as Asset;

const SECURITY: LibrarySecurity = {
  library: { name: "jwcrypto", ecosystem: "pypi", modules: ["jwcrypto"], modeledFor: "1.x" },
  types: { "jwk.JWK()": ["JWK"], "jws.JWS()": ["JWS"], "jwe.JWE()": ["JWE"] },
  crypto: [
    { api: "jwk.JWK.generate", operation: "keygen", function: "other", algorithm: [{ from: kw("kty"), names: { RSA: { family: "RSA", algorithm: "RSA", key_bits: 2048, function: "other" }, EC: P256, OKP: { family: "EdDSA", algorithm: "OKP", key_bits: null, function: "signature" }, AKP: mldsa("44") } }, { from: kw("crv"), names: JWCRYPTO_CURVES }, { from: kw("alg"), names: JWCRYPTO_ALGS }, { absent: [kw("crv")], default: P256, note: "EC with no crv is P-256 (jwk.py:560-567). RSA with no size is 2048 (jwk.py:482-484). OKP requires crv. AKP requires alg (ML-DSA-44/65/87)" }], keySize: kw("size"), note: "kty is required" },
    { api: "jwk.JWK", operation: "key-import", function: "other", algorithm: [{ from: kw("alg"), names: JWCRYPTO_ALGS }, { from: kw("crv"), names: JWCRYPTO_CURVES }, { fromKey: true }], note: "a JWK dict; the kty/crv/alg decide" },
    { api: "jws.JWS().add_signature", operation: "jwt-sign", function: "signature", protocol: "JWS", algorithm: [{ from: kw("alg"), names: JWCRYPTO_ALGS }, { from: { arg: -1, option: ["protected", "alg"] }, names: JWCRYPTO_ALGS }, { fromKey: true }], key: kw("key"), payload: { arg: -1, option: "payload" }, note: "alg is required, in the argument or in a header; there is no default (jws.py:469-485)" },
    { api: "jws.JWS().verify", operation: "jwt-verify", function: "signature", protocol: "JWS", algorithm: [{ from: kw("alg"), names: JWCRYPTO_ALGS }, { fromKey: true }], key: kw("key"), note: "allowed algs default to default_allowed_algs, which adds ML-DSA-44/65/87 when cryptography has them (jws.py:37-48)" },
    { api: "jwe.JWE().add_recipient", operation: "encrypt", function: "public_key_encryption", protocol: "JWE", algorithm: [{ from: kw("alg"), names: JWCRYPTO_ALGS }, { fromKey: true }], key: kw("key") },
    { api: "jwe.JWE().decrypt", operation: "decrypt", function: "public_key_encryption", protocol: "JWE", algorithm: [{ fromKey: true }], key: kw("key") },
  ],
  guards: [{ api: "jws.JWS().verify", as: "check", proves: "authentication", note: "raises InvalidJWSSignature" }],
  inert: ["jwa", "jwk", "jws", "jwe", "common", "jwt"],
};

/**
 * jwcrypto 1 (`import jwcrypto.jwk`). `JWK.generate(kty="RSA")` is 2048 bits unless `size` is
 * passed; `kty="EC"` with no `crv` is P-256. `JWS.add_signature` has no default `alg`.
 * ML-DSA-44/65/87 are post-quantum and are allowed by default when cryptography provides them.
 */
export function jwcrypto() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default jwcrypto;
