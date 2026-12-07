import type { Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const ecdsa = (parameters: string, key_bits: number): Asset => ({ family: "ECDSA", algorithm: `ECDSA ${parameters}`, parameters, key_bits, function: "signature" });

/** The curve presets `new ec(name)` accepts (lib/elliptic/curves.js:43-184; ec/index.js:18-22). */
const EC_CURVES: AssetTable = {
  p192: ecdsa("P-192", 192),
  p224: ecdsa("P-224", 224),
  p256: ecdsa("P-256", 256),
  p384: ecdsa("P-384", 384),
  p521: ecdsa("P-521", 521),
  secp256k1: ecdsa("secp256k1", 256),
  // A Montgomery curve: `ec` can only derive (ECDH) with it; README "Supported curves" says it cannot do ECDSA.
  curve25519: { family: "X25519", algorithm: "X25519", parameters: "X25519", key_bits: 256, function: "key_exchange" },
  // ECDSA-style signing over the Edwards curve (README: use `ed25519` instead of `curve25519` for ECDSA); not EdDSA.
  ed25519: { family: "ECDSA", algorithm: "ECDSA over the Ed25519 curve (non-standard)", parameters: "Ed25519", key_bits: 256, function: "signature" },
};

const ED25519: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };

const MAKER = "the curve of the `ec` value this was made from decides";
const maker = (api: string, operation: CryptoOp["operation"], fn?: CryptoOp["function"]): CryptoOp => ({ api, operation, ...(fn ? { function: fn } : {}), algorithm: [{ fromMaker: true }], note: MAKER });
const ed = (api: string, operation: CryptoOp["operation"], fn?: CryptoOp["function"]): CryptoOp => ({ api, operation, ...(fn ? { function: fn } : {}), algorithm: [{ fixed: ED25519 }] });

/** Methods of an `ec` key pair (lib/elliptic/ec/key.js:53-116). */
const ecKeyPair = (made: string, priv: boolean): CryptoOp[] => [
  maker(`${made}.verify`, "verify", "signature"),
  maker(`${made}.getPublic`, "key-export", "other"),
  ...(priv ? [maker(`${made}.sign`, "sign", "signature"), maker(`${made}.derive`, "key-agreement", "key_exchange"), maker(`${made}.getPrivate`, "key-export", "other")] : []),
];

const SECURITY: LibrarySecurity = {
  library: {
    name: "elliptic",
    ecosystem: "npm",
    modules: ["elliptic"],
    modeledFor: "6.x",
  },
  crypto: [
    {
      api: "ec",
      operation: "other",
      function: "signature",
      algorithm: [{ from: 0, names: EC_CURVES }],
      note: "the curve name is not a string literal in reach (a `curves.*` preset object or custom curve options are not read); `ec()` with no curve throws (ec/index.js:18-29)",
    },
    maker("ec().genKeyPair", "keygen", "other"),
    maker("ec().keyPair", "key-import", "other"),
    maker("ec().keyFromPrivate", "key-import", "other"),
    maker("ec().keyFromPublic", "key-import", "other"),
    maker("ec().sign", "sign", "signature"),
    maker("ec().verify", "verify", "signature"),
    maker("ec().recoverPubKey", "verify", "signature"),
    maker("ec().getKeyRecoveryParam", "other", "signature"),
    ...ecKeyPair("ec().genKeyPair()", true),
    ...ecKeyPair("ec().keyFromPrivate()", true),
    ...ecKeyPair("ec().keyPair()", true),
    ...ecKeyPair("ec().keyFromPublic()", false),
    { api: "eddsa", operation: "other", function: "signature", algorithm: [{ fixed: ED25519 }], note: "`new eddsa(curve)` asserts the curve is `ed25519` (eddsa/index.js:11-12)" },
    ed("eddsa().sign", "sign"),
    ed("eddsa().verify", "verify"),
    ed("eddsa().keyFromSecret", "key-import", "other"),
    ed("eddsa().keyFromPublic", "key-import", "other"),
    ed("eddsa().makeSignature", "other"),
    ed("eddsa().keyFromSecret().sign", "sign"),
    ed("eddsa().keyFromSecret().verify", "verify"),
    ed("eddsa().keyFromSecret().getPublic", "key-export", "other"),
    ed("eddsa().keyFromSecret().getSecret", "key-export", "other"),
    ed("eddsa().keyFromPublic().verify", "verify"),
    ed("eddsa().keyFromPublic().getPublic", "key-export", "other"),
    { api: "rand", operation: "other", scope: "symmetric", note: "brorand: random bytes" },
  ],
  inert: ["utils.*", "curve.base", "curve.short", "curve.mont", "curve.edwards", "curves.PresetCurve", "eddsa().encodePoint", "eddsa().decodePoint", "eddsa().encodeInt", "eddsa().decodeInt", "eddsa().hashInt", "eddsa().isPoint"],
};

/**
 * elliptic. `new ec(name)` fixes the curve for every key, signature and shared secret made from it
 * (`ec.genKeyPair()`, `ec.keyFromPrivate(k).sign(msg)`, `key.derive(pub)`); `new eddsa("ed25519")` is Ed25519.
 */
export function elliptic() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default elliptic;
