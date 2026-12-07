import type { Arg, Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const SECP: Asset = { family: "ECDSA", algorithm: "ECDSA secp256k1", parameters: "secp256k1", key_bits: 256, function: "signature" };
const SCHNORR: Asset = { family: "ECDSA", algorithm: "BIP340 Schnorr secp256k1", parameters: "secp256k1", key_bits: 256, function: "signature" };
const ECDH: Asset = { family: "ECDH", algorithm: "ECDH secp256k1", parameters: "secp256k1", key_bits: 256, function: "key_exchange" };

const RECEIVERS = ["PrivateKey()", "keys.PrivateKey()"];

const SECURITY: LibrarySecurity = {
  library: { name: "coincurve", ecosystem: "pypi", modules: ["coincurve"], modeledFor: "21.x" },
  types: { "PrivateKey()": ["PrivateKey"], "PublicKey()": ["PublicKey"], "PublicKeyXOnly()": ["PublicKeyXOnly"], "keys.PrivateKey()": ["PrivateKey"], "keys.PublicKey()": ["PublicKey"] },
  crypto: [
    ...["PrivateKey", "keys.PrivateKey"].map((api): CryptoOp => ({ api, operation: "keygen", function: "signature", algorithm: [{ fixed: SECP }], note: "secret=None generates a random secp256k1 key; a passed secret imports one (keys.py:29). This library is secp256k1 only" })),
    ...["PrivateKey.from_hex", "PrivateKey.from_int", "PrivateKey.from_der", "PrivateKey.from_pem", "keys.PrivateKey.from_hex", "keys.PrivateKey.from_int", "keys.PrivateKey.from_der", "keys.PrivateKey.from_pem"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ fixed: SECP }] })),
    ...RECEIVERS.flatMap((r): CryptoOp[] => [
      { api: `${r}.sign`, operation: "sign", function: "signature", algorithm: [{ fixed: SECP }], payload: p(0, "message"), note: "hasher defaults to sha256 (keys.py:43)" },
      { api: `${r}.sign_recoverable`, operation: "sign", function: "signature", algorithm: [{ fixed: SECP }], payload: p(0, "message"), note: "recoverable ECDSA; hasher defaults to sha256 (keys.py:126)" },
      { api: `${r}.sign_schnorr`, operation: "sign", function: "signature", algorithm: [{ fixed: SCHNORR }], payload: p(0, "message"), note: "BIP340 Schnorr on secp256k1 (keys.py:78)" },
      { api: `${r}.ecdh`, operation: "key-agreement", function: "key_exchange", algorithm: [{ fixed: ECDH }], key: p(0, "public_key"), note: "ECDH on secp256k1 (keys.py:163)" },
    ]),
    ...["PublicKey", "keys.PublicKey"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ fixed: SECP }], note: "a public key from bytes (keys.py:340)" })),
    ...["PublicKey().verify", "keys.PublicKey().verify"].map((api): CryptoOp => ({ api, operation: "verify", function: "signature", algorithm: [{ fixed: SECP }], payload: p(1, "message"), note: "hasher defaults to sha256 (keys.py:518)" })),
    ...["PublicKeyXOnly", "keys.PublicKeyXOnly"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ fixed: SCHNORR }] })),
    ...["PublicKeyXOnly().verify", "keys.PublicKeyXOnly().verify"].map((api): CryptoOp => ({ api, operation: "verify", function: "signature", algorithm: [{ fixed: SCHNORR }], payload: p(1, "message"), note: "BIP340 verify (keys.py:735)" })),
    { api: "utils.verify_signature", operation: "verify", function: "signature", algorithm: [{ fixed: SECP }], key: p(2, "public_key"), payload: p(1, "message"), note: "hasher defaults to sha256 (utils.py:101)" },
  ],
  inert: ["der", "ecdsa", "context", "utils", "keys"],
};

/**
 * coincurve 21 (`import coincurve`): libsecp256k1. `PrivateKey()` generates a secp256k1 key when
 * `secret` is absent. `sign` / `verify` default to SHA-256. `sign_schnorr` is BIP340. `ecdh` is
 * ECDH on secp256k1. No other curve, and no post-quantum algorithm.
 */
export function coincurve() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default coincurve;
