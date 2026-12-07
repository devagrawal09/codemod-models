import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const ED25519: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };

const RUST: RustCrate = {
  crate: "ed25519_compact",
  kind: "fixed",
  asset: ED25519,
  note: "ed25519-compact: standard Ed25519 signing and verification",
  // The crate-level fallback must not label seed/noise/signature bytes as keys
  // or classify the unsupported blind-key and X25519 APIs as standard Ed25519.
  notPublicKey: "^ed25519_compact::(?!(?:KeyPair|SecretKey|PublicKey)::)",
  exports: ["KeyPair", "PublicKey", "SecretKey"],
  returns: {
    "KeyPair::generate": { type: "KeyPair" },
    "KeyPair::from_seed": { type: "KeyPair" },
    "KeyPair::from_slice": { type: "KeyPair", fallible: true },
    "SecretKey::from_slice": { type: "SecretKey", fallible: true },
    "PublicKey::from_slice": { type: "PublicKey", fallible: true },
    "SecretKey::public_key": { type: "PublicKey" },
  },
  fields: { KeyPair: { sk: "SecretKey", pk: "PublicKey" } },
};

const op = (api: string, operation: CryptoOp["operation"], extra: Pick<CryptoOp, "payload" | "note"> = {}): CryptoOp => ({
  api, operation, function: "signature", algorithm: [{ fixed: ED25519 }], ...extra,
});

const CRYPTO: CryptoOp[] = [
  op("KeyPair::generate", "keygen", { note: "`random` feature" }),
  op("KeyPair::from_seed", "keygen"),
  op("KeyPair::from_slice", "key-import"),
  op("SecretKey::new", "key-import"),
  op("SecretKey::from_slice", "key-import"),
  op("PublicKey::new", "key-import"),
  op("PublicKey::from_slice", "key-import"),
  op("SecretKey().public_key", "key-export"),
  op("SecretKey().sign", "sign", { payload: 0, note: "the second argument is optional signing noise, not the payload" }),
  op("PublicKey().verify", "verify", { payload: 0, note: "returns Err on failure" }),
];

/** ed25519-compact 1.x: Ed25519 key and signature facts for the Rust inventory. */
export function ed25519Compact() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "ed25519-compact", ecosystem: "crates", modules: ["ed25519_compact"], modeledFor: "1.x" },
      rust: RUST,
      crypto: CRYPTO,
    }],
  };
}

export default ed25519Compact;
