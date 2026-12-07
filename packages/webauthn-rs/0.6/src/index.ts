import type { Asset, AssetTable, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

/** `COSEAlgorithm` (webauthn-rs-proto `src/cose.rs:10-40`, re-exported as `webauthn_rs::prelude::COSEAlgorithm`). */
const COSE: AssetTable = {
  "ES256": { "family": "ECDSA", "algorithm": "ECDSA P-256 with SHA-256", "parameters": "P-256", "key_bits": 256, "function": "signature" },
  "ES384": { "family": "ECDSA", "algorithm": "ECDSA P-384 with SHA-384", "parameters": "P-384", "key_bits": 384, "function": "signature" },
  "ES521": { "family": "ECDSA", "algorithm": "ECDSA P-521 with SHA-512", "parameters": "P-521", "key_bits": 521, "function": "signature" },
  "RS256": { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-256", "key_bits": null, "function": "signature" },
  "RS384": { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-384", "key_bits": null, "function": "signature" },
  "RS512": { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-512", "key_bits": null, "function": "signature" },
  "PS256": { "family": "RSA", "algorithm": "RSASSA-PSS with SHA-256", "key_bits": null, "function": "signature" },
  "PS384": { "family": "RSA", "algorithm": "RSASSA-PSS with SHA-384", "key_bits": null, "function": "signature" },
  "PS512": { "family": "RSA", "algorithm": "RSASSA-PSS with SHA-512", "key_bits": null, "function": "signature" },
  "EDDSA": { "family": "EdDSA", "algorithm": "EdDSA", "key_bits": null, "function": "signature" },
  "INSECURE_RS1": { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5 with SHA-1", "key_bits": null, "function": "signature" }
};

const DEFAULT_LIST: Asset = { "family": "unknown", "algorithm": "WebAuthn default allow-list (ES256, ES384, RS256)", "parameters": "ES256, ES384, RS256 in 0.6; ES256, RS256 in 0.5", "key_bits": null, "function": "signature" };
const DEFAULT_NOTE = "the library default: WebauthnBuilder::new sets algorithms = COSEAlgorithm::secure_algs() (lib.rs:305), which is ES256, ES384, RS256 in 0.6.2 (webauthn-rs-proto cose.rs:45-56) and ES256, RS256 in 0.5.5; the builder has no setter. The list is offered to the authenticator; each credential's own key decides which one signs (ECDSA P-256 / P-384 or RSA PKCS#1 v1.5 SHA-256 at assertion, webauthn-rs-core crypto.rs:526-567)";

/**
 * The crate's crypto facts for the Rust pass. A relying party (`Webauthn`) verifies signatures made by the user's
 * authenticator; the authenticator's credential key decides the algorithm, out of the allow-list the relying party
 * sends. The builder call carries the default list as a constant; `COSEAlgorithm::*` written next to a call names one.
 */
const RUST: RustCrate = {
  "crate": "webauthn_rs",
  "kind": "multi",
  "returns": {
    "WebauthnBuilder::build": { "type": "Webauthn", "fallible": true },
    "prelude::WebauthnBuilder::build": { "type": "Webauthn", "fallible": true }
  },
  "note": "webauthn-rs: each credential's public key (from the user's authenticator) decides the signature algorithm, within the relying party's allow-list (default ES256, ES384, RS256)",
  "notPublicKey": "(^|::)(Url|Uuid|WebauthnError|WebauthnResult|fake|AttestationCaListBuilder|DEFAULT_AUTHENTICATOR_TIMEOUT)(::|$)",
  "constants": [
    { "pattern": "COSEAlgorithm::ES256\\b", "asset": COSE["ES256"] as Asset },
    { "pattern": "COSEAlgorithm::ES384\\b", "asset": COSE["ES384"] as Asset },
    { "pattern": "COSEAlgorithm::ES521\\b", "asset": COSE["ES521"] as Asset, "note": "ES521 credentials fail verification in 0.6.2 (crypto.rs:548-558)" },
    { "pattern": "COSEAlgorithm::RS256\\b", "asset": COSE["RS256"] as Asset, "note": "the modulus is the credential key's" },
    { "pattern": "COSEAlgorithm::RS384\\b", "asset": COSE["RS384"] as Asset },
    { "pattern": "COSEAlgorithm::RS512\\b", "asset": COSE["RS512"] as Asset },
    { "pattern": "COSEAlgorithm::PS256\\b", "asset": COSE["PS256"] as Asset },
    { "pattern": "COSEAlgorithm::PS384\\b", "asset": COSE["PS384"] as Asset },
    { "pattern": "COSEAlgorithm::PS512\\b", "asset": COSE["PS512"] as Asset },
    { "pattern": "COSEAlgorithm::EDDSA\\b", "asset": COSE["EDDSA"] as Asset, "note": "Ed25519 or Ed448 by the key's curve" },
    { "pattern": "COSEAlgorithm::INSECURE_RS1\\b", "asset": COSE["INSECURE_RS1"] as Asset },
    { "pattern": "WebauthnBuilder::new\\b", "asset": DEFAULT_LIST, "note": DEFAULT_NOTE }
  ],
  "exports": [
    "Webauthn", "WebauthnBuilder",
    "prelude::Webauthn", "prelude::WebauthnBuilder", "prelude::COSEAlgorithm",
    "prelude::Passkey", "prelude::PasskeyAuthentication", "prelude::PasskeyRegistration",
    "prelude::PublicKeyCredential", "prelude::RegisterPublicKeyCredential",
    "prelude::Url", "prelude::Uuid", "prelude::WebauthnError"
  ]
};

/** The crate's calls, by Rust path. Receiver methods (written `Type().method`) complement the crate-level facts. */
const CRYPTO: CryptoOp[] = [
  { "api": "WebauthnBuilder::new", "operation": "other", "function": "signature", "protocol": "WebAuthn", "algorithm": [{ "fromKey": true }], "note": DEFAULT_NOTE },
  { "api": "WebauthnBuilder().danger_set_user_presence_only_security_keys", "operation": "other", "protocol": "WebAuthn", "note": "`danger-user-presence-only-security-keys` feature: security keys without user verification (lib.rs:383)" },
  { "api": "WebauthnBuilder().build", "operation": "other", "protocol": "WebAuthn" },
  ...passkeyMethods(),
];

/** Relying-party start/finish methods (lib.rs:537-1576). */
function passkeyMethods(): CryptoOp[] {
  const startReg = (api: string, line: string): CryptoOp => ({ api: `Webauthn().${api}`, operation: "keygen", function: "signature", protocol: "WebAuthn", note: `creates a registration challenge with the pubKeyCredParams allow-list (${line}); the authenticator, not the relying party, generates the new credential key pair.` });
  const startAuth = (api: string, line: string): CryptoOp => ({ api: `Webauthn().${api}`, operation: "other", function: "signature", protocol: "WebAuthn", note: `creates an authentication challenge for an existing credential (${line}); assertion verification occurs at finish.` });
  const finishReg = (api: string, line: string, attested = false): CryptoOp => ({ api: `Webauthn().${api}`, operation: attested ? "cert-verify" : "key-import", function: "signature", protocol: "WebAuthn", algorithm: [{ fromKey: true }], note: `returns a credential containing the authenticator's public key${attested ? "; verifies the required attestation chain" : ""} (${line}).` });
  const finishAuth = (api: string, line: string): CryptoOp => ({ api: `Webauthn().${api}`, operation: "verify", function: "signature", protocol: "WebAuthn", algorithm: [{ fromKey: true }], note: `verifies the assertion with the stored credential key: ES256, ES384 or RS256 (webauthn-rs-core crypto.rs:526-567) (${line}).` });
  return [
    startReg("start_passkey_registration", "lib.rs:537-576"),
    startReg("start_google_passkey_in_google_password_manager_only_registration", "lib.rs:601"),
    finishReg("finish_passkey_registration", "lib.rs:655-666"),
    startAuth("start_passkey_authentication", "lib.rs:677"),
    finishAuth("finish_passkey_authentication", "lib.rs:719"),
    startReg("start_securitykey_registration", "lib.rs:840"),
    finishReg("finish_securitykey_registration", "lib.rs:935"),
    startAuth("start_securitykey_authentication", "lib.rs:957"),
    finishAuth("finish_securitykey_authentication", "lib.rs:997"),
    startReg("start_attested_passkey_registration", "lib.rs:1142"),
    finishReg("finish_attested_passkey_registration", "lib.rs:1229", true),
    startAuth("start_attested_passkey_authentication", "lib.rs:1251"),
    finishAuth("finish_attested_passkey_authentication", "lib.rs:1304"),
    startAuth("start_discoverable_authentication", "lib.rs:1320"),
    { api: "Webauthn().identify_discoverable_authentication", operation: "other", function: "signature", protocol: "WebAuthn", note: "extracts the user handle and credential ID for lookup; the result is unverified until finish_discoverable_authentication" },
    finishAuth("finish_discoverable_authentication", "lib.rs:1397"),
    finishAuth("finish_discoverable_authentication_v2", "lib.rs:1437"),
    startReg("start_attested_resident_key_registration", "lib.rs:1451"),
    finishReg("finish_attested_resident_key_registration", "lib.rs:1522", true),
    startAuth("start_attested_resident_key_authentication", "lib.rs:1544"),
    finishAuth("finish_attested_resident_key_authentication", "lib.rs:1576"),
  ];
}

/**
 * webauthn-rs: a WebAuthn / passkey relying party. The user's authenticator key decides the signature algorithm, out
 * of the default allow-list ES256, ES384, RS256 (0.5: ES256, RS256).
 *
 * ```ts
 * const crates = [...webauthnRs().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function webauthnRs() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "webauthn-rs", ecosystem: "crates", modules: ["webauthn_rs"], modeledFor: "0.5.x, 0.6.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default webauthnRs;
