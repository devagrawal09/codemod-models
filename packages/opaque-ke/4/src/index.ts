import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const RISTRETTO255: Asset = { "family": "ECDH", "algorithm": "ristretto255", "parameters": "ristretto255", "key_bits": 256, "function": "key_exchange" };
const X25519: Asset = { "family": "X25519", "algorithm": "X25519", "parameters": "X25519", "key_bits": 256, "function": "key_exchange" };
const P256: Asset = { "family": "ECDH", "algorithm": "ECDH P-256", "parameters": "P-256", "key_bits": 256, "function": "key_exchange" };
const P384: Asset = { "family": "ECDH", "algorithm": "ECDH P-384", "parameters": "P-384", "key_bits": 384, "function": "key_exchange" };
const P521: Asset = { "family": "ECDH", "algorithm": "ECDH P-521", "parameters": "P-521", "key_bits": 521, "function": "key_exchange" };

/** The suite note every call carries when no group is named next to it. */
const SUITE = "opaque-ke: the application's `impl CipherSuite` decides the OPRF group (OprfCs), the key exchange (TripleDh<G, H>, SigmaI<SIG, G, H>; TripleDhKem<G, H, K> in the 4.1 / 5.0 pre-releases) and the KSF; that impl is a type declaration, not a call, so it is not next to the call";

/**
 * The crate's crypto facts for the Rust pass. OPAQUE (RFC 9807) is an augmented PAKE: an OPRF on the password plus
 * an authenticated key exchange. Neither is named at the call: `ServerSetup::<Suite>::new(&mut rng)` only names the
 * application's suite type. A group or KEM type written in the call's statement (`PrivateKey::<Ristretto255>`) is read.
 */
const RUST: RustCrate = {
  "crate": "opaque_ke",
  "kind": "multi",
  "returns": {
    "ClientRegistration::start": { "type": "ClientRegistrationStartResult", "fallible": true },
    "ClientLogin::start": { "type": "ClientLoginStartResult", "fallible": true },
    "ServerLogin::start": { "type": "ServerLoginStartResult", "fallible": true },
    "ServerLogin::deserialize": { "type": "ServerLogin", "fallible": true }
  },
  "fields": {
    "ClientRegistrationStartResult": { "state": "ClientRegistration" },
    "ClientLoginStartResult": { "state": "ClientLogin" },
    "ServerLoginStartResult": { "state": "ServerLogin" }
  },
  "typeSelections": ["ciphersuite::CipherSuite", "CipherSuite"].map((trait) => ({
    trait,
    item: "KeyExchange",
    operation: "key-agreement",
    function: "key_exchange",
    protocol: "OPAQUE",
    groups: { TripleDh: { Ristretto255: RISTRETTO255, Curve25519: X25519 } },
  })),
  "note": SUITE,
  "notPublicKey": "(^|::)(errors|ProtocolError|ksf|Identity|hash|generic_array|rand|argon2|Identifiers|ClientRegistrationFinishParameters|ClientLoginFinishParameters|ServerLoginParameters)(::|$)",
  "exports": [
    "ServerSetup", "ClientRegistration", "ServerRegistration", "ClientLogin", "ServerLogin",
    "RegistrationResponse", "RegistrationUpload",
    "ClientRegistrationFinishParameters", "ClientLoginFinishParameters", "ServerLoginParameters",
    "Ristretto255", "Curve25519", "TripleDh", "CipherSuite"
  ],
  "constants": [
    { "pattern": "TripleDhKem[^;]*MlKem512\\b|ml_kem::MlKem512\\b", "asset": { "family": "ML-KEM", "algorithm": "OPAQUE-3DH + ML-KEM-512", "parameters": "ML-KEM-512 + the 3DH group", "key_bits": null, "function": "key_exchange" }, "note": "hybrid TripleDhKem: ML-KEM shared secret mixed with the three DH products; the OPRF stays classical. 4.1.0-pre / 5.0.0-pre, `kem` feature (key_exchange/tripledh_kem.rs); not in 4.0.1" },
    { "pattern": "TripleDhKem[^;]*MlKem768\\b|ml_kem::MlKem768\\b", "asset": { "family": "ML-KEM", "algorithm": "OPAQUE-3DH + ML-KEM-768", "parameters": "ML-KEM-768 + the 3DH group", "key_bits": null, "function": "key_exchange" }, "note": "hybrid TripleDhKem (the documented choice, lib.rs:709-736 of 4.1.0-pre.2); the OPRF stays classical. `kem` feature; not in 4.0.1" },
    { "pattern": "TripleDhKem[^;]*MlKem1024\\b|ml_kem::MlKem1024\\b", "asset": { "family": "ML-KEM", "algorithm": "OPAQUE-3DH + ML-KEM-1024", "parameters": "ML-KEM-1024 + the 3DH group", "key_bits": null, "function": "key_exchange" }, "note": "hybrid TripleDhKem; the OPRF stays classical. `kem` feature; not in 4.0.1" },
    { "pattern": "\\bRistretto255\\b", "asset": RISTRETTO255, "note": "ristretto255 (default feature): the OPRF group or the 3DH group, discrete log over Curve25519" },
    { "pattern": "\\bCurve25519\\b", "asset": X25519, "note": "Curve25519 is a key-exchange group only (`curve25519` feature; it cannot be the OPRF group)" },
    { "pattern": "\\bNistP256\\b", "asset": P256, "note": "p256::NistP256 as OPRF or key-exchange group" },
    { "pattern": "\\bNistP384\\b", "asset": P384, "note": "p384::NistP384 as OPRF or key-exchange group" },
    { "pattern": "\\bNistP521\\b", "asset": P521, "note": "p521::NistP521 as OPRF or key-exchange group" }
  ]
};

/** The crate's calls, by Rust path. Receiver methods (written `Type().method`) complement the crate-level facts. */
const CRYPTO: CryptoOp[] = [
  { "api": "ServerSetup::new", "operation": "keygen", "function": "key_exchange", "protocol": "OPAQUE", "algorithm": [{ "fromKey": true }], "note": "generates the server's long-term key-exchange key pair in the suite's KeyExchange group and the OPRF seed (opaque.rs:161-167). " + SUITE },
  { "api": "ServerSetup::new_with_key_pair", "operation": "key-import", "function": "key_exchange", "protocol": "OPAQUE", "algorithm": [{ "fromKey": true }], "key": 1 },
  { "api": "ServerSetup::deserialize", "operation": "key-import", "function": "key_exchange", "protocol": "OPAQUE", "algorithm": [{ "fromKey": true }], "key": 0, "note": "restores the persisted server key pair and OPRF seed" },
  { "api": "ClientRegistration::start", "operation": "other", "protocol": "OPAQUE", "note": "OPRF blind of the password (opaque.rs:308)" },
  { "api": "ClientRegistration().finish", "operation": "keygen", "function": "key_exchange", "protocol": "OPAQUE", "note": "derives the client's key pair from the OPRF output and builds the envelope (opaque.rs:328). `ClientRegistrationStartResult.state.finish` is this method." },
  { "api": "ClientRegistration::deserialize", "operation": "other", "protocol": "OPAQUE", "note": "restores the OPRF blind state and blinded element, not a key pair or key-exchange state (opaque.rs:294)" },
  { "api": "RegistrationResponse::deserialize", "operation": "key-import", "function": "key_exchange", "protocol": "OPAQUE", "key": 0, "note": "parses the server's static public key (server_s_pk) using the suite's KeyExchange group (messages.rs:262-270). " + SUITE },
  { "api": "RegistrationUpload::deserialize", "operation": "key-import", "function": "key_exchange", "protocol": "OPAQUE", "key": 0, "note": "parses the client's static public key (client_s_pk) using the suite's KeyExchange group (messages.rs:307-313). " + SUITE },
  { "api": "ServerRegistration::start", "operation": "other", "protocol": "OPAQUE", "note": "OPRF evaluation with the server setup (opaque.rs:431)" },
  { "api": "ServerRegistration::finish", "operation": "other", "protocol": "OPAQUE", "note": "wraps the already-parsed client upload (public key + envelope) as the password file (opaque.rs:447)" },
  { "api": "ServerRegistration::deserialize", "operation": "key-import", "function": "key_exchange", "protocol": "OPAQUE", "algorithm": [{ "fromKey": true }], "key": 0, "note": "restores a password file via RegistrationUpload::deserialize, including the client's static public key (opaque.rs:401). " + SUITE },
  { "api": "ClientLogin::start", "operation": "key-agreement", "function": "key_exchange", "protocol": "OPAQUE", "note": "OPRF blind + KE1 (opaque.rs:507)" },
  { "api": "ClientLogin().finish", "operation": "key-agreement", "function": "key_exchange", "protocol": "OPAQUE", "note": "KE3; authenticates the server (opaque.rs:531). `ClientLoginStartResult.state.finish` is this method." },
  { "api": "ClientLogin::deserialize", "operation": "key-import", "function": "key_exchange", "protocol": "OPAQUE", "algorithm": [{ "fromKey": true }], "note": "restores a login state (opaque.rs:488)" },
  { "api": "ServerLogin::start", "operation": "key-agreement", "function": "key_exchange", "protocol": "OPAQUE", "note": "generates and builds KE2 with the server's long-term private key via the suite's KeyExchange (opaque.rs:771-794). Returns the challenge and ServerLogin state; the client is not yet authenticated." },
  { "api": "ServerLogin().finish", "operation": "key-agreement", "function": "key_exchange", "protocol": "OPAQUE", "note": "completes the authenticated key exchange via KeyExchange::finish_ke (opaque.rs:798-816). The built-in exchanges verify the KE3 MAC (SigmaI also verifies the client's signature) before releasing the session key. Authentication still happens when the result's key is unused." },
  { "api": "ServerLogin::deserialize", "operation": "key-import", "function": "key_exchange", "protocol": "OPAQUE", "algorithm": [{ "fromKey": true }], "key": 0, "note": "restores KE2 state, not a new handshake or verification (opaque.rs:626). TripleDh and TripleDhKem restore session key material and an expected MAC; SigmaI also restores the client's public key." },
  { "api": "ServerSetup().serialize", "operation": "key-export", "function": "key_exchange", "protocol": "OPAQUE", "algorithm": [{ "fromKey": true }], "note": "persists the server key pair and OPRF seed (opaque.rs:208)." },
  { "api": "keypair::PrivateKey::serialize", "operation": "key-export", "function": "key_exchange", "algorithm": [{ "fromKey": true }], "note": "the group is the type parameter (keypair.rs:109)." },
  { "api": "keypair::PrivateKey::deserialize", "operation": "key-import", "function": "key_exchange", "algorithm": [{ "fromKey": true }], "note": "the group is the type parameter (PrivateKey::<Ristretto255>)" },
  { "api": "keypair::PublicKey::deserialize", "operation": "key-import", "function": "key_exchange", "algorithm": [{ "fromKey": true }], "key": 0, "note": "deserializes a public key in the type parameter's group (keypair.rs:197-205)" },
  { "api": "TripleDhKem", "operation": "kem", "function": "key_exchange", "protocol": "OPAQUE", "algorithm": [{ "fixed": { "family": "ML-KEM", "algorithm": "OPAQUE-3DH + ML-KEM-768", "parameters": "ML-KEM-768 + the 3DH group", "key_bits": null, "function": "key_exchange" } }], "note": "a KeyExchange type, not a call: 4.1.0-pre.1+ and 5.0.0-pre.0 with the `kem` feature (key_exchange/tripledh_kem.rs:1-19,236). Absent from 4.0.1, the latest stable release" }
];

/**
 * opaque-ke: the OPAQUE augmented PAKE. The application's CipherSuite type decides the groups and the key exchange;
 * it is not next to the calls, so the Rust pass leaves them needs_validation unless a group type is written there.
 *
 * ```ts
 * const crates = [...opaqueKe().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function opaqueKe() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "opaque-ke", ecosystem: "crates", modules: ["opaque_ke"], modeledFor: "4.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default opaqueKe;
