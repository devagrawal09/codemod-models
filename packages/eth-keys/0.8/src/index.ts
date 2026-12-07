import type { Arg, Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const SECP: Asset = { family: "ECDSA", algorithm: "ECDSA secp256k1", parameters: "secp256k1", key_bits: 256, function: "signature" };

/** `keys` is a KeyAPI instance whose PrivateKey/PublicKey are these classes (`main.py:25-29,112`). */
const PRIV = ["datatypes.PrivateKey()", "KeyAPI.PrivateKey()", "main.KeyAPI.PrivateKey()"];
const PUB = ["datatypes.PublicKey()", "KeyAPI.PublicKey()", "main.KeyAPI.PublicKey()"];

const SECURITY: LibrarySecurity = {
  library: { name: "eth-keys", ecosystem: "pypi", modules: ["eth_keys"], modeledFor: "0.8.x" },
  types: { "datatypes.PrivateKey()": ["PrivateKey"], "datatypes.PublicKey()": ["PublicKey"], "KeyAPI()": ["KeyAPI"], "main.KeyAPI()": ["KeyAPI"] },
  crypto: [
    ...["datatypes.PrivateKey", "KeyAPI.PrivateKey", "main.KeyAPI.PrivateKey"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ fixed: SECP }], note: "32 secret bytes; secp256k1 only (datatypes.py:236). `from eth_keys import keys` then `keys.PrivateKey` is this class" })),
    ...["datatypes.PublicKey", "KeyAPI.PublicKey", "main.KeyAPI.PublicKey"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ fixed: SECP }], note: "an uncompressed secp256k1 public key (datatypes.py:147)" })),
    ...PRIV.flatMap((r): CryptoOp[] => [
      { api: `${r}.sign_msg`, operation: "sign", function: "signature", algorithm: [{ fixed: SECP }], payload: p(0, "message"), note: "keccak256 of the message, then ECDSA secp256k1 (datatypes.py:249)" },
      { api: `${r}.sign_msg_hash`, operation: "sign", function: "signature", algorithm: [{ fixed: SECP }], payload: p(0, "message_hash"), note: "ECDSA secp256k1 over a 32-byte hash (datatypes.py:253)" },
      { api: `${r}.sign_msg_non_recoverable`, operation: "sign", function: "signature", algorithm: [{ fixed: SECP }], payload: p(0, "message") },
      { api: `${r}.sign_msg_hash_non_recoverable`, operation: "sign", function: "signature", algorithm: [{ fixed: SECP }], payload: p(0, "message_hash") },
    ]),
    ...PUB.flatMap((r): CryptoOp[] => [
      { api: `${r}.verify_msg`, operation: "verify", function: "signature", algorithm: [{ fixed: SECP }], payload: p(0, "message") },
      { api: `${r}.verify_msg_hash`, operation: "verify", function: "signature", algorithm: [{ fixed: SECP }], payload: p(0, "message_hash") },
    ]),
    ...["KeyAPI()", "main.KeyAPI()"].flatMap((r): CryptoOp[] => [
      { api: `${r}.ecdsa_sign`, operation: "sign", function: "signature", algorithm: [{ fixed: SECP }], key: p(1, "private_key"), payload: p(0, "message_hash"), note: "ECDSA secp256k1 (main.py:34)" },
      { api: `${r}.ecdsa_sign_non_recoverable`, operation: "sign", function: "signature", algorithm: [{ fixed: SECP }], key: p(1, "private_key"), payload: p(0, "message_hash") },
      { api: `${r}.ecdsa_verify`, operation: "verify", function: "signature", algorithm: [{ fixed: SECP }], key: p(2, "public_key"), payload: p(0, "message_hash"), note: "returns False on a bad signature (main.py:66)" },
      { api: `${r}.ecdsa_recover`, operation: "other", function: "signature", algorithm: [{ fixed: SECP }], payload: p(0, "message_hash"), note: "recovers the secp256k1 public key (main.py:81)" },
    ]),
  ],
  inert: ["keys", "datatypes", "main", "backends"],
};

/**
 * eth-keys 0.8 (`import eth_keys`, usually `from eth_keys import keys`). Keys are secp256k1.
 * `keys.PrivateKey` is `datatypes.PrivateKey` (also `KeyAPI.PrivateKey`). `sign_msg` hashes with
 * keccak256 and signs. There is no key-generation call and no other curve.
 */
export function ethKeys() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ethKeys;
