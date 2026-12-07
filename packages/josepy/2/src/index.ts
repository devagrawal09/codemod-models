import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });
const ec = (parameters: string, bits: number): Asset => ({ family: "ECDSA", algorithm: `ECDSA ${parameters}`, parameters, key_bits: bits, function: "signature" });

/** Algorithms registered in `josepy/jwa.py:191-216`. There is no ML-DSA. */
export const JOSEPY_ALGS: AssetTable = {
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
  ES384: ec("P-384", 384),
  ES512: ec("P-521", 521),
};

const sign = (api: string): CryptoOp => ({
  api,
  operation: "jwt-sign",
  function: "signature",
  protocol: "JWS",
  algorithm: [{ from: p(2, "alg"), names: JOSEPY_ALGS }],
  key: p(1, "key"),
  payload: p(0, "payload"),
  note: "alg is required; there is no default (jws.py:235-239)",
});

const SECURITY: LibrarySecurity = {
  library: { name: "josepy", ecosystem: "pypi", modules: ["josepy"], modeledFor: "2.x" },
  types: { "jws.JWS()": ["JWS"], "jwk.JWK()": ["JWK"] },
  crypto: [
    sign("jws.JWS.sign"),
    sign("jws.Signature.sign"),
    { api: "jws.JWS.verify", operation: "jwt-verify", function: "signature", protocol: "JWS", algorithm: [{ fromKey: true }], key: p(0, "key"), note: "the signature's alg decides (jws.py:306)" },
    { api: "jws.Signature.verify", operation: "jwt-verify", function: "signature", protocol: "JWS", algorithm: [{ fromKey: true }], key: p(1, "key") },
    { api: "jwk.JWK", operation: "key-import", function: "signature", protocol: "JWK", algorithm: [{ fromKey: true }], note: "a JWK; the key type decides. This package does not generate keys" },
  ],
  guards: [
    { api: "jws.JWS.verify", as: "check", proves: "authentication", note: "returns False on a bad signature" },
    { api: "jws.Signature.verify", as: "check", proves: "authentication" },
  ],
  inert: ["b64", "errors", "json_util", "util", "jwa", "jwk", "jws"],
};

/**
 * josepy 2 (`import josepy`). `JWS.sign(payload, key, alg)` requires an algorithm object
 * (`RS256`, `ES256`, ...). There is no default and no post-quantum algorithm. `verify` returns
 * False on a bad signature.
 */
export function josepy() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default josepy;
