import type { Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/** ECDSA on secp256k1: the only curve the library has. */
const ECDSA: Asset = { family: "ECDSA", algorithm: "ECDSA secp256k1", parameters: "secp256k1", key_bits: 256, function: "signature" };
/** A secp256k1 key or point, outside a signature or a key agreement. */
const KEY: Asset = { family: "ECDSA", algorithm: "ECDSA secp256k1", parameters: "secp256k1", key_bits: 256, function: "other" };
/** ECDH on secp256k1. */
const ECDH: Asset = { family: "ECDH", algorithm: "ECDH secp256k1", parameters: "secp256k1", key_bits: 256, function: "key_exchange" };

const op = (api: string, operation: CryptoOp["operation"], asset: Asset, extra: Partial<CryptoOp> = {}): CryptoOp => ({ api, operation, algorithm: [{ fixed: asset }], ...extra });

const SECURITY: LibrarySecurity = {
  library: {
    name: "secp256k1",
    ecosystem: "npm",
    modules: [
      "secp256k1"
    ],
    modeledFor: "5.x"
  },
  crypto: [
    op("ecdsaSign", "sign", ECDSA, { payload: 0, key: 1 }),
    op("ecdsaVerify", "verify", ECDSA, { payload: 1, key: 2 }),
    op("ecdsaRecover", "verify", ECDSA, { note: "recovers the signer's public key from a signature and its recovery id" }),
    op("ecdh", "key-agreement", ECDH, { key: 1, note: "without options.hashfn the shared secret is SHA-256 of the compressed shared point" }),
    op("publicKeyCreate", "key-export", KEY),
    op("privateKeyVerify", "other", KEY, { note: "checks that 32 bytes are a valid secp256k1 private key; the library has no key generator, a key is random bytes checked with this" }),
    op("publicKeyVerify", "other", KEY, { note: "checks that bytes are a valid secp256k1 public key" }),
    op("publicKeyConvert", "other", KEY, { note: "re-encodes a public key, compressed or uncompressed" }),
    op("privateKeyNegate", "other", KEY),
    op("privateKeyTweakAdd", "other", KEY, { note: "key derivation by tweak (BIP32 and similar)" }),
    op("privateKeyTweakMul", "other", KEY, { note: "key derivation by tweak" }),
    op("publicKeyNegate", "other", KEY),
    op("publicKeyCombine", "other", KEY),
    op("publicKeyTweakAdd", "other", KEY, { note: "key derivation by tweak (BIP32 and similar)" }),
    op("publicKeyTweakMul", "other", KEY, { note: "key derivation by tweak" }),
    op("signatureNormalize", "other", ECDSA),
    op("signatureExport", "other", ECDSA, { note: "encodes a compact signature as DER" }),
    op("signatureImport", "other", ECDSA, { note: "parses a DER signature" }),
    { api: "contextRandomize", operation: "other", scope: "symmetric", note: "seeds side-channel blinding with random bytes" }
  ]
};

/**
 * secp256k1 (cryptocoinjs, native bindings with an elliptic fallback). Every function is on the one curve
 * secp256k1: `ecdsaSign`/`ecdsaVerify`/`ecdsaRecover` are ECDSA, `ecdh` is ECDH, the key and signature helpers
 * work on secp256k1 keys and signatures.
 */
export function secp256k1() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default secp256k1;
