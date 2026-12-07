import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const ECDSA: Asset = { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature" };
const ECDH: Asset = { family: "ECDH", algorithm: "ECDH P-256", parameters: "P-256", key_bits: 256, function: "key_exchange" };
const ED25519: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };

const PRIVATE = "api::private_key::PrivateKey";
const COSE = "ctap::data_formats::CoseKey";

function op(api: string, operation: CryptoOp["operation"], note: string, asset?: Asset, payload?: number): CryptoOp {
  return {
    api, operation, note,
    ...(asset ? { algorithm: [{ fixed: asset }], function: asset.function } : { algorithm: [{ fromKey: true }] }),
    ...(payload === undefined ? {} : { payload }),
  };
}

// PrivateKey owns an actual provider key, whereas CoseKey holds a wire
// representation. CoseKey::try_from validates the COSE structure and tag;
// try_into_ecdh_public_key is the separate provider-key import boundary.
const CRYPTO: CryptoOp[] = [
  {
    ...op(`${PRIVATE}::new`, "keygen", "Generates a credential key; the SignatureAlgorithm argument selects ES256 or feature-gated Ed25519."),
    function: "signature",
    algorithm: [{ from: 1, names: { Es256: ECDSA, Eddsa: ED25519 } }],
  },
  op(`${PRIVATE}::new_ecdsa`, "keygen", "Selects ES256 (P-256 with SHA-256) explicitly.", ECDSA),
  op(`${PRIVATE}::from_cbor`, "key-import", "Decodes a tagged CBOR value and imports the wrapped key with the matching provider."),
  op(`${PRIVATE}().get_pub_key`, "key-export", "Derives the public key and encodes it as COSE."),
  { ...op(`${PRIVATE}().sign_and_encode`, "sign", "Signs with the stored variant; encodes an ES256 signature as DER or an Ed25519 signature as raw bytes.", undefined, 0), function: "signature" },
  op(`${PRIVATE}().export`, "key-export", "Exports the provider's wrapped key representation, not necessarily a raw scalar."),
  op(`${PRIVATE}().to_cbor`, "key-export", "Exports the provider key and its algorithm tag into CBOR."),
  op(`${COSE}::from_ecdh_public_key`, "key-export", "Encodes an ECDH public key as COSE EC2/P-256 with alg -25.", ECDH),
  op(`${COSE}::from_ecdsa_public_key`, "key-export", "Encodes an ECDSA public key as COSE EC2/P-256 with alg ES256.", ECDSA),
  op(`${COSE}::from_ed25519_public_key`, "key-export", "Encodes an Ed25519 public key as COSE OKP; requires the ed25519 feature.", ED25519),
  op(`${COSE}::try_from`, "key-import", "Decodes and validates COSE key fields; can hold ECDH, ES256 or feature-gated Ed25519. This does not validate the point with the crypto provider."),
  op(`${COSE}().try_into_ecdh_public_key`, "key-import", "Checks the COSE type and curve and imports a P-256 ECDH public key through the provider.", ECDH),
];

// The package models these public entry points, not every CTAP or transport
// call. Use the same exact path table for exclusions and static call assets.
const callPath = (api: string) => `opensk::${api.replace("().", "::")}`;
const RUST: RustCrate = {
  crate: "opensk",
  kind: "multi",
  note: "OpenSK: the credential algorithm comes from the key variant or COSE tag (ES256, ECDH P-256, or feature-gated Ed25519 as applicable)",
  notPublicKey: `^opensk::(?!(?:${CRYPTO.map(({ api }) => callPath(api).slice("opensk::".length)).join("|")})$)`,
  constants: CRYPTO.flatMap(({ api, algorithm }) => algorithm?.flatMap((selector) =>
    "fixed" in selector ? [{ pattern: `^${callPath(api)}(?: |$)`, asset: selector.fixed }] : []) ?? []),
  exports: [PRIVATE, COSE],
  returns: {
    [`${PRIVATE}::new`]: { type: PRIVATE, fallible: true },
    [`${PRIVATE}::new_ecdsa`]: { type: PRIVATE, fallible: true },
    [`${PRIVATE}::from_cbor`]: { type: PRIVATE, fallible: true },
    [`${PRIVATE}::get_pub_key`]: { type: COSE, fallible: true },
    [`${COSE}::from_ecdh_public_key`]: { type: COSE },
    [`${COSE}::from_ecdsa_public_key`]: { type: COSE },
    [`${COSE}::from_ed25519_public_key`]: { type: COSE },
    [`${COSE}::try_from`]: { type: COSE, fallible: true },
  },
};

export function opensk() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "opensk", ecosystem: "crates", modules: ["opensk"], modeledFor: "0.1.x" },
      rust: RUST,
      crypto: CRYPTO,
    }],
  };
}

export default opensk;
