import type { Arg, Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const ED25519: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };

const at = (paths: string[], name: string) => paths.map((r) => (r ? `${r}.${name}` : name));

const SECURITY: LibrarySecurity = {
  library: { name: "ed25519", ecosystem: "pypi", modules: ["ed25519"], modeledFor: "1.x" },
  types: { "SigningKey()": ["SigningKey"], "VerifyingKey()": ["VerifyingKey"], "keys.SigningKey()": ["SigningKey"], "keys.VerifyingKey()": ["VerifyingKey"] },
  crypto: [
    ...at(["", "keys"], "create_keypair").map((api): CryptoOp => ({ api, operation: "keygen", function: "signature", algorithm: [{ fixed: ED25519 }], note: "a random 32-byte seed (keys.py:6-12). No curve argument: this package is Ed25519 only" })),
    ...at(["", "keys"], "SigningKey").map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ fixed: ED25519 }], note: "a seed (sk_s is required); prefix defaults to empty (keys.py:76)" })),
    ...at(["", "keys"], "VerifyingKey").map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ fixed: ED25519 }], note: "a verifying key (vk_s is required) (keys.py:132)" })),
    ...["SigningKey()", "keys.SigningKey()", "create_keypair()"].flatMap((r): CryptoOp[] => [
      { api: `${r}.sign`, operation: "sign", function: "signature", algorithm: [{ fixed: ED25519 }], payload: p(0, "msg"), note: "Ed25519; prefix defaults to empty (keys.py:116)" },
      { api: `${r}.get_verifying_key`, operation: "other", function: "signature", algorithm: [{ fixed: ED25519 }], note: "the matching verifying key" },
    ]),
    ...["VerifyingKey()", "keys.VerifyingKey()"].map((r): CryptoOp => ({ api: `${r}.verify`, operation: "verify", function: "signature", algorithm: [{ fixed: ED25519 }], payload: p(1, "msg"), note: "raises BadSignatureError (keys.py:161)" })),
  ],
  guards: ["VerifyingKey().verify", "keys.VerifyingKey().verify"].map((api) => ({ api, as: "check" as const, proves: "authentication" as const, note: "raises BadSignatureError on a bad signature" })),
  inert: ["BadSignatureError", "BadPrefixError", "from_ascii", "to_ascii", "remove_prefix", "keys"],
};

/**
 * ed25519 1 (`import ed25519`). `create_keypair()` makes an Ed25519 key. `SigningKey.sign` and
 * `VerifyingKey.verify` are Ed25519. There is no curve argument and no other algorithm.
 */
export function ed25519() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ed25519;
