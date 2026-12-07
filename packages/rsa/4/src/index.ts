import type { Arg, Asset, AssetTable, CryptoFunction, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const asset = (fn: CryptoFunction, algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: fn });

/**
 * Hash names `rsa.pkcs1.HASH_METHODS` (pkcs1.py:52-78). `sign` and `sign_hash` require one;
 * there is no default hash.
 */
export const RSA_HASHES: AssetTable = {
  MD5: asset("signature", "RSASSA-PKCS1-v1_5 with MD5"),
  "SHA-1": asset("signature", "RSASSA-PKCS1-v1_5 with SHA-1"),
  "SHA-224": asset("signature", "RSASSA-PKCS1-v1_5 with SHA-224"),
  "SHA-256": asset("signature", "RSASSA-PKCS1-v1_5 with SHA-256"),
  "SHA-384": asset("signature", "RSASSA-PKCS1-v1_5 with SHA-384"),
  "SHA-512": asset("signature", "RSASSA-PKCS1-v1_5 with SHA-512"),
  "SHA3-256": asset("signature", "RSASSA-PKCS1-v1_5 with SHA3-256"),
  "SHA3-384": asset("signature", "RSASSA-PKCS1-v1_5 with SHA3-384"),
  "SHA3-512": asset("signature", "RSASSA-PKCS1-v1_5 with SHA3-512"),
};

const KEY = asset("other", "RSA");
const PKCS1_SIG = asset("signature", "RSASSA-PKCS1-v1_5");
const PKCS1_ENC = asset("public_key_encryption", "RSAES-PKCS1-v1_5");

const at = (paths: string[], name: string) => paths.map((r) => (r ? `${r}.${name}` : name));

const SECURITY: LibrarySecurity = {
  library: { name: "rsa", ecosystem: "pypi", modules: ["rsa"], modeledFor: "4.x" },
  types: { "PublicKey()": ["PublicKey"], "PrivateKey()": ["PrivateKey"], "key.PublicKey()": ["PublicKey"], "key.PrivateKey()": ["PrivateKey"] },
  crypto: [
    ...at(["", "key"], "newkeys").map((api): CryptoOp => ({ api, operation: "keygen", function: "other", algorithm: [{ fixed: KEY }], keySize: p(0, "nbits"), note: "nbits is required; exponent defaults to 65537 (key.py:45,786)" })),
    { api: "key.gen_keys", operation: "keygen", function: "other", algorithm: [{ fixed: KEY }], keySize: p(0, "nbits"), note: "nbits is required; exponent defaults to 65537 (key.py:753)" },
    ...at(["", "pkcs1"], "sign").map((api): CryptoOp => ({ api, operation: "sign", function: "signature", algorithm: [{ from: p(2, "hash_method"), names: RSA_HASHES }], key: p(1, "priv_key"), payload: p(0, "message"), note: "hash_method is required; PKCS#1 v1.5 (pkcs1.py:320)" })),
    ...at(["", "pkcs1"], "sign_hash").map((api): CryptoOp => ({ api, operation: "sign", function: "signature", algorithm: [{ from: p(2, "hash_method"), names: RSA_HASHES }, { fixed: PKCS1_SIG }], key: p(1, "priv_key"), note: "signs a precomputed hash; hash_method is required (pkcs1.py:287)" })),
    ...at(["", "pkcs1"], "verify").map((api): CryptoOp => ({ api, operation: "verify", function: "signature", algorithm: [{ fromKey: true }, { fixed: PKCS1_SIG }], key: p(2, "pub_key"), payload: p(0, "message"), note: "the hash is recovered from the PKCS#1 signature (pkcs1.py:342)" })),
    ...at(["", "pkcs1"], "find_signature_hash").map((api): CryptoOp => ({ api, operation: "verify", function: "signature", algorithm: [{ fromKey: true }, { fixed: PKCS1_SIG }], key: p(1, "pub_key"), note: "returns the hash name embedded in the signature (pkcs1.py:380)" })),
    ...at(["", "pkcs1"], "encrypt").map((api): CryptoOp => ({ api, operation: "encrypt", function: "public_key_encryption", algorithm: [{ fixed: PKCS1_ENC }], key: p(1, "pub_key"), payload: p(0, "message"), note: "PKCS#1 v1.5 encryption (pkcs1.py:172)" })),
    ...at(["", "pkcs1"], "decrypt").map((api): CryptoOp => ({ api, operation: "decrypt", function: "public_key_encryption", algorithm: [{ fixed: PKCS1_ENC }], key: p(1, "priv_key"), note: "PKCS#1 v1.5 decryption (pkcs1.py:204)" })),
    ...["PublicKey", "PrivateKey", "key.PublicKey", "key.PrivateKey"].map((api): CryptoOp => ({ api, operation: "key-import", function: "other", algorithm: [{ fixed: KEY }], note: "a key built from numbers; the modulus decides the size" })),
    ...["PublicKey.load_pkcs1", "PrivateKey.load_pkcs1", "key.PublicKey.load_pkcs1", "key.PrivateKey.load_pkcs1", "PublicKey.load_pkcs1_openssl_pem", "PublicKey.load_pkcs1_openssl_der", "key.PublicKey.load_pkcs1_openssl_pem", "key.PublicKey.load_pkcs1_openssl_der"].map((api): CryptoOp => ({ api, operation: "key-import", function: "other", algorithm: [{ fixed: KEY }], note: "a PEM or DER key; the modulus decides the size (key.py, inherited load_pkcs1)" })),
    { api: "PrivateKey().blinded_decrypt", operation: "decrypt", function: "public_key_encryption", algorithm: [{ fixed: PKCS1_ENC }], note: "raw RSA private operation (key.py:465)" },
    { api: "key.PrivateKey().blinded_decrypt", operation: "decrypt", function: "public_key_encryption", algorithm: [{ fixed: PKCS1_ENC }], note: "raw RSA private operation (key.py:465)" },
    { api: "PrivateKey().blinded_encrypt", operation: "encrypt", function: "public_key_encryption", algorithm: [{ fixed: PKCS1_ENC }], payload: p(0, "message"), note: "raw RSA private operation used as a signature primitive (key.py:489)" },
    { api: "key.PrivateKey().blinded_encrypt", operation: "encrypt", function: "public_key_encryption", algorithm: [{ fixed: PKCS1_ENC }], payload: p(0, "message"), note: "raw RSA private operation used as a signature primitive (key.py:489)" },
  ],
  guards: at(["", "pkcs1"], "verify").map((api) => ({ api, as: "check" as const, proves: "authentication" as const, note: "raises VerificationError on a bad signature" })),
  inert: ["compute_hash", "pkcs1.compute_hash", "DecryptionError", "VerificationError", "pkcs1.CryptoError", "pkcs1", "key", "common", "core", "transform", "prime", "cli", "util", "pkcs1_v2"],
};

/**
 * rsa 4 (`import rsa`). `newkeys(nbits)` generates an RSA key; the size is required and the
 * exponent defaults to 65537. `sign` / `verify` are PKCS#1 v1.5 (the hash name is required).
 * `encrypt` / `decrypt` are PKCS#1 v1.5. No post-quantum algorithm.
 */
export function rsa() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default rsa;
