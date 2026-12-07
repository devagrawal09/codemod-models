import type { Arg, CryptoOp, GuardApi, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string | string[]): Arg => ({ arg, option });
const ALGS_NONE = "algorithms=None (the default) accepts whatever alg the token header names, among the key's (jws.py:253-259)";

const SECURITY: LibrarySecurity = {
  library: { name: "python-jose", ecosystem: "pypi", modules: ["jose"], modeledFor: "3.x" },
  crypto: [
    ...([["jwt.encode", 0, "claims"], ["jws.sign", 0, "payload"]] as const).map(([api, payload, name]): CryptoOp => ({
      api,
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [
        { from: p(api === "jwt.encode" ? 2 : 3, "algorithm"), names: "jwa" },
        { absent: [p(api === "jwt.encode" ? 2 : 3, "algorithm")], default: "symmetric", note: "algorithm defaults to HS256 (jwt.py:24, jws.py:16)" },
      ],
      key: p(1, "key"),
      payload: p(payload, name),
      note: "the `algorithm` argument signs; an `alg` in `headers` only overrides the header text (jws.py:132-136)",
    })),
    { api: "jwt.decode", operation: "jwt-verify", function: "signature", protocol: "JWT", algorithm: [{ from: p(2, "algorithms"), names: "jwa", list: true }, { fromKey: true }], key: p(1, "key"), note: ALGS_NONE },
    { api: "jws.verify", operation: "jwt-verify", function: "signature", protocol: "JWT", algorithm: [{ from: p(2, "algorithms"), names: "jwa", list: true }, { fromKey: true }], key: p(1, "key"), note: ALGS_NONE },
    {
      api: "jwe.encrypt",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: [{ from: p(3, "algorithm"), names: "jwa" }, { absent: [p(3, "algorithm")], default: "symmetric", note: "algorithm defaults to dir: the key is the content key (jwe.py:14)" }],
      key: p(1, "key"),
      payload: p(0, "plaintext"),
      note: "RSA1_5, RSA-OAEP and RSA-OAEP-256 are public-key key management; ECDH-ES is not in ALGORITHMS.SUPPORTED, so encrypt rejects it (constants.py:54-72)",
    },
    { api: "jwe.decrypt", operation: "decrypt", function: "public_key_encryption", protocol: "JWE", algorithm: [{ fromKey: true }], key: p(1, "key"), note: "the token header's alg decides, with the key" },
    { api: "jwk.construct", operation: "key-import", function: "other", protocol: "JWK", algorithm: [{ from: p(1, "algorithm"), names: "jwa" }, { fromKey: true }], note: "no algorithm: the JWK's `alg` (jwk.py:63-80)" },
    ...["jwt.get_unverified_header", "jwt.get_unverified_headers", "jwt.get_unverified_claims", "jws.get_unverified_header", "jws.get_unverified_headers", "jws.get_unverified_claims", "jwe.get_unverified_header"].map((api): CryptoOp => ({ api, operation: "other", scope: "symmetric", note: "reads the token; no cryptography" })),
  ],
  guards: ["jwt.decode", "jws.verify"].map((api): GuardApi => ({ api, as: "check", proves: "authentication", note: "raises JWTError / JWSError on a bad signature or claim" })),
  switches: [
    { api: "jwt.decode", arg: p(3, ["options", "verify_signature"]), concern: "jwt-verify", unsafe: [false], note: "options={\"verify_signature\": False} skips the signature (jwt.py:156-159)" },
    { api: "jws.verify", arg: p(3, "verify"), concern: "jwt-verify", unsafe: [false], note: "verify=False returns the payload unchecked" },
  ],
  inert: ["constants", "constants.ALGORITHMS", "exceptions", "utils", "backends", "jwk.get_key", "jwk.register_key"],
};

/**
 * python-jose 3 (`import jose`). `jwt.encode` / `jws.sign(..., algorithm="HS256")` sign HS256 unless
 * `algorithm` is given; `jwt.decode` / `jws.verify` verify against an `algorithms` allow-list, and
 * with none accept the header's alg. `jwe.encrypt` defaults to `dir` (symmetric).
 */
export function pythonJose() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pythonJose;
