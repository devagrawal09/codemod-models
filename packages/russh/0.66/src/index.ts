import type { Asset, AssetTable, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

type Constant = NonNullable<RustCrate["constants"]>[number];

const KEX = (algorithm: string, family: string, parameters: string, key_bits: number | null): Asset => ({ family, algorithm, parameters, key_bits, function: "key_exchange" });
const SIG = (algorithm: string, family: string, parameters: string | undefined, key_bits: number | null): Asset => ({ family, algorithm, ...(parameters ? { parameters } : {}), key_bits, function: "signature" });

/** SSH key-exchange names, `russh::kex::*` (`src/kex/mod.rs:276-340`). */
const KEX_NAMES: AssetTable = {
  "MLKEM768X25519_SHA256": KEX("mlkem768x25519-sha256", "ML-KEM", "ML-KEM-768 + X25519", null),
  "MLKEM768NISTP256_SHA256": KEX("mlkem768nistp256-sha256", "ML-KEM", "ML-KEM-768 + P-256", null),
  "MLKEM1024NISTP384_SHA384": KEX("mlkem1024nistp384-sha384", "ML-KEM", "ML-KEM-1024 + P-384", null),
  "SNTRUP761X25519_SHA512": KEX("sntrup761x25519-sha512", "NTRU-Prime", "sntrup761 + X25519", null),
  "SNTRUP761X25519_SHA512_OPENSSH": KEX("sntrup761x25519-sha512@openssh.com", "NTRU-Prime", "sntrup761 + X25519", null),
  "CURVE25519": KEX("curve25519-sha256", "X25519", "X25519", 256),
  "CURVE25519_PRE_RFC_8731": KEX("curve25519-sha256@libssh.org", "X25519", "X25519", 256),
  "ECDH_SHA2_NISTP256": KEX("ecdh-sha2-nistp256", "ECDH", "P-256", 256),
  "ECDH_SHA2_NISTP384": KEX("ecdh-sha2-nistp384", "ECDH", "P-384", 384),
  "ECDH_SHA2_NISTP521": KEX("ecdh-sha2-nistp521", "ECDH", "P-521", 521),
  "DH_G1_SHA1": KEX("diffie-hellman-group1-sha1", "DH", "Oakley group 2 (1024-bit MODP)", 1024),
  "DH_G14_SHA1": KEX("diffie-hellman-group14-sha1", "DH", "group 14 (2048-bit MODP)", 2048),
  "DH_G14_SHA256": KEX("diffie-hellman-group14-sha256", "DH", "group 14 (2048-bit MODP)", 2048),
  "DH_G15_SHA512": KEX("diffie-hellman-group15-sha512", "DH", "group 15 (3072-bit MODP)", 3072),
  "DH_G16_SHA512": KEX("diffie-hellman-group16-sha512", "DH", "group 16 (4096-bit MODP)", 4096),
  "DH_G17_SHA512": KEX("diffie-hellman-group17-sha512", "DH", "group 17 (6144-bit MODP)", 6144),
  "DH_G18_SHA512": KEX("diffie-hellman-group18-sha512", "DH", "group 18 (8192-bit MODP)", 8192),
  "DH_GEX_SHA1": KEX("diffie-hellman-group-exchange-sha1", "DH", "group exchange (size negotiated)", null),
  "DH_GEX_SHA256": KEX("diffie-hellman-group-exchange-sha256", "DH", "group exchange (size negotiated)", null)
};

const ED25519 = SIG("Ed25519", "EdDSA", "Ed25519", 256);
const MLDSA44_ED25519 = SIG("ssh-mldsa44-ed25519", "ML-DSA", "ML-DSA-44 + Ed25519", null);
const MLDSA87_P384 = SIG("ssh-mldsa87-p384", "ML-DSA", "ML-DSA-87 + ECDSA P-384", null);
const RSA = (key_bits: number | null) => SIG("RSA", "RSA", undefined, key_bits);

/** The defaults a `Config::default()` / `Preferred::default()` carries (`src/negotiation.rs:168-193,248-283`). */
const DEFAULTS: Asset = { "family": "unknown", "algorithm": "SSH defaults (kex mlkem768x25519-sha256 first; negotiated)", "parameters": "kex: mlkem768x25519-sha256, curve25519-sha256(@libssh.org), dh-gex-sha256, dh-group18/17/16/15-sha512, dh-group14-sha256; host keys: Ed25519, ECDSA P-256/384/521, RSA (sha512, sha256, sha1), ssh-mldsa44-ed25519, ssh-mldsa87-p384", "key_bits": null, "function": "key_exchange" };
const DEFAULTS_NOTE = "the library default: Preferred::DEFAULT (negotiation.rs:248-283) offers SAFE_KEX_ORDER (negotiation.rs:168-193): mlkem768x25519-sha256 (default feature kex-mlkem; hybrid ML-KEM-768 + X25519) first, then curve25519-sha256, curve25519-sha256@libssh.org, diffie-hellman-group-exchange-sha256, group18/17/16/15-sha512, group14-sha256. sntrup761x25519 only with the non-default kex-sntrup feature; mlkem768nistp256 / mlkem1024nistp384 only in Preferred::POST_QUANTUM. Host keys: Ed25519, ECDSA P-256/384/521, RSA rsa-sha2-512/256/ssh-rsa, then ML-DSA composites (key-mldsa, 0.66). The negotiated kex is the first the peer also supports: a peer without ML-KEM gets curve25519. 0.65.4 has the same kex order (no sntrup, no nistp hybrids, no ML-DSA host keys)";

/** Constants shared by `russh::keys` and the older `russh_keys` crate: the key algorithm a key generation names. */
const KEY_CONSTANTS: Constant[] = [
  { "pattern": "MlDsa44Ed25519\\b", "asset": MLDSA44_ED25519, "note": "composite ML-DSA-44 + Ed25519 (ssh-key 0.7.0-rc.13 algorithm.rs:102-151, `key-mldsa` default feature in russh 0.66); both signatures must verify" },
  { "pattern": "MlDsa87P384\\b", "asset": MLDSA87_P384, "note": "composite ML-DSA-87 + ECDSA P-384 (ssh-key 0.7.0-rc.13 algorithm.rs:106-151, `key-mldsa`)" },
  { "pattern": "PrivateKey::random\\([^;]*Algorithm::Rsa\\b", "asset": RSA(4096), "note": "the library default: ssh-key PrivateKey::random makes RSA keys of DEFAULT_RSA_KEY_SIZE = 4096 (ssh-key 0.7.0-rc.13 private.rs:179,633-636)" },
  { "pattern": "generate_rsa\\(\\s*1024\\b", "asset": RSA(1024), "note": "russh-keys <= 0.45 KeyPair::generate_rsa(bits, hash) (key.rs:326)" },
  { "pattern": "generate_rsa\\(\\s*2048\\b", "asset": RSA(2048) },
  { "pattern": "generate_rsa\\(\\s*3072\\b", "asset": RSA(3072) },
  { "pattern": "generate_rsa\\(\\s*4096\\b", "asset": RSA(4096) },
  { "pattern": "Algorithm::Ed25519\\b|generate_ed25519\\b|Ed25519Keypair\\b", "asset": ED25519 },
  { "pattern": "EcdsaCurve::NistP256\\b", "asset": SIG("ECDSA P-256 with SHA-256", "ECDSA", "P-256", 256) },
  { "pattern": "EcdsaCurve::NistP384\\b", "asset": SIG("ECDSA P-384 with SHA-384", "ECDSA", "P-384", 384) },
  { "pattern": "EcdsaCurve::NistP521\\b", "asset": SIG("ECDSA P-521 with SHA-512", "ECDSA", "P-521", 521) },
  { "pattern": "Algorithm::Rsa\\b|generate_rsa\\b", "asset": RSA(null), "note": "RSA: the modulus is the key's, or a size in code that is not a literal next to the call" },
  { "pattern": "Algorithm::Dsa\\b", "asset": SIG("ssh-dss", "DSA", undefined, 1024), "note": "SSH DSA keys are 1024-bit (`key-dsa` feature, not default)" }
];

/** A kex name as a whole word (`CURVE25519` does not match `CURVE25519_PRE_RFC_8731`). */
const kexConstant = (name: string, note?: string): Constant => ({ "pattern": `\\b${name}\\b`, "asset": KEX_NAMES[name] as Asset, ...(note ? { note } : {}) });

/**
 * The crate's crypto facts for the Rust pass. The SSH algorithms are negotiated: `Preferred` lists what this side
 * offers. A kex name or key algorithm written in the call's statement is read (first match in this order: PQ hybrid
 * kex, classical kex, DH group-exchange sizes, key algorithms); a `Config::default()` / `Preferred::default()` with
 * no list in the statement is the library default (ML-KEM hybrid offered first).
 */
const RUST: RustCrate = {
  "crate": "russh",
  "kind": "multi",
  "note": "russh: SSH; the key exchange is negotiated from Preferred.kex (default mlkem768x25519-sha256 first, then curve25519 and DH), host and user keys carry their own algorithm",
  "notPublicKey": "(^|::)(cipher|mac|compression|ChannelMsg|ChannelId|Channel|ChannelStream|ChannelReadHalf|ChannelWriteHalf|CryptoVec|Pty|Sig|Disconnect|Error|Limits|MethodSet|MethodKind|SshId|Names|ssh_encoding|signature|HashAlg)(::|$)",
  "constants": [
    kexConstant("MLKEM768X25519_SHA256", "hybrid ML-KEM-768 + X25519 (default feature kex-mlkem; kex/hybrid_mlkem.rs)"),
    kexConstant("MLKEM768NISTP256_SHA256", "hybrid ML-KEM-768 + P-256, RFC 10042 (default feature kex-mlkem-nistp; in Preferred::POST_QUANTUM, not in the default list)"),
    kexConstant("MLKEM1024NISTP384_SHA384", "hybrid ML-KEM-1024 + P-384, RFC 10042 (kex-mlkem-nistp; in Preferred::POST_QUANTUM only)"),
    kexConstant("SNTRUP761X25519_SHA512_OPENSSH", "hybrid Streamlined NTRU Prime 761 + X25519 (non-default kex-sntrup feature). NTRU Prime is a post-quantum KEM but not a NIST standard: the family is NTRU-Prime, which the inventory counts as post-quantum"),
    kexConstant("SNTRUP761X25519_SHA512", "hybrid Streamlined NTRU Prime 761 + X25519 (non-default kex-sntrup feature); family NTRU-Prime, see the README"),
    kexConstant("CURVE25519_PRE_RFC_8731"),
    kexConstant("CURVE25519"),
    kexConstant("ECDH_SHA2_NISTP256"),
    kexConstant("ECDH_SHA2_NISTP384"),
    kexConstant("ECDH_SHA2_NISTP521"),
    kexConstant("DH_G1_SHA1", "1024-bit MODP with SHA-1 (hash-sha1 default feature)"),
    kexConstant("DH_G14_SHA1"),
    kexConstant("DH_G14_SHA256"),
    kexConstant("DH_G15_SHA512"),
    kexConstant("DH_G16_SHA512"),
    kexConstant("DH_G17_SHA512"),
    kexConstant("DH_G18_SHA512"),
    { "pattern": "GexParams::(new|for_client_config)\\(\\s*2048\\b", "asset": KEX("diffie-hellman-group-exchange (min 2048)", "DH", "group exchange, minimum 2048-bit group", 2048), "note": "GexParams::new(min, preferred, max): the minimum group the client accepts; 2048 is the lowest allowed (client/mod.rs:2697)" },
    { "pattern": "GexParams::(new|for_client_config)\\(\\s*3072\\b", "asset": KEX("diffie-hellman-group-exchange (min 3072)", "DH", "group exchange, minimum 3072-bit group", 3072) },
    { "pattern": "GexParams::(new|for_client_config)\\(\\s*4096\\b", "asset": KEX("diffie-hellman-group-exchange (min 4096)", "DH", "group exchange, minimum 4096-bit group", 4096) },
    { "pattern": "GexParams::default\\(", "asset": KEX("diffie-hellman-group-exchange (min 3072)", "DH", "group exchange, min 3072, preferred 8192, max 8192", 3072), "note": "the library default GexParams (client/mod.rs, impl Default for GexParams: 3072 / 8192 / 8192)" },
    kexConstant("DH_GEX_SHA256", "the group size is negotiated: GexParams (client default min 3072, preferred 8192, max 8192)"),
    kexConstant("DH_GEX_SHA1", "the group size is negotiated: GexParams"),
    ...KEY_CONSTANTS,
    { "pattern": "(Preferred|Config)::default\\(", "asset": DEFAULTS, "note": DEFAULTS_NOTE }
  ],
  "traits": ["Signer", "Verifier"],
  "returns": {
    ...Object.fromEntries(["keys::ssh_key::certificate", "keys::ssh_key::certificate::builder"].flatMap((module) =>
      ["new", "new_with_validity_times", "new_with_random_nonce"].map((method) =>
        [`${module}::Builder::${method}`, { type: `${module}::Builder`, fallible: true }] as const))),
    ...Object.fromEntries(["keys", "keys::ssh_key"].flatMap((module) => [
      [`${module}::PrivateKey::key_data`, { type: "keys::ssh_key::private::KeypairData" }],
      [`${module}::PublicKey::key_data`, { type: "keys::ssh_key::public::KeyData" }],
    ])),
  },
  "exports": [
    "keys::decode_secret_key", "keys::load_secret_key", "keys::load_public_key", "keys::load_openssh_certificate",
    "keys::parse_public_key_base64", "keys::check_known_hosts", "keys::check_known_hosts_path",
    "keys::PrivateKey", "keys::PublicKey", "keys::Certificate", "keys::Algorithm", "keys::EcdsaCurve",
  ]
};

/** The older crate (russh-keys 0.38-0.49, `use russh_keys::...`). 0.46+ re-exports ssh-key's `PrivateKey`; 0.45 and older have `key::KeyPair`. */
const RUST_KEYS: RustCrate = {
  "crate": "russh_keys",
  "kind": "multi",
  "note": "russh-keys: SSH key handling; the key generation names the algorithm (KeyPair::generate_ed25519 / generate_rsa(bits, hash) in 0.45 and older, PrivateKey::random(rng, Algorithm) in 0.46+), a loaded key carries its own",
  "notPublicKey": "(^|::)(Error|ssh_encoding|signature|HashAlg|helpers)(::|$)",
  "constants": KEY_CONSTANTS,
  "traits": ["Signer", "Verifier"]
};

/** `russh::keys` exposes the same ssh-key public key under both re-export paths. */
const PUBLIC_KEY_EXPORT: CryptoOp[] = ["keys", "keys::ssh_key"].flatMap((module) => [
  ...["encode_openssh", "to_openssh", "to_bytes", "write_openssh", "write_openssh_file", "public_key_bytes", "public_key_base64"].map(
    (method): CryptoOp => ({
      api: `${module}::PublicKey().${method}`,
      operation: "key-export",
      function: "signature",
      protocol: "SSH",
      algorithm: [{ fromKey: true }],
      note: "Serializes an existing SSH public key, preserving its algorithm. Does not sign or verify.",
    }),
  ),
  ...["public_key_bytes", "public_key_base64"].map((method): CryptoOp => ({
    api: `${module}::PrivateKey().${method}`,
    operation: "key-export",
    function: "signature",
    protocol: "SSH",
    algorithm: [{ fromKey: true }],
    note: "PublicKeyBase64 uses PrivateKey::public_key(); only the public half is encoded.",
  })),
]);

/** The crate's calls, by Rust path. The Rust pass consumes typed receiver facts and documents path operations here. */
const CRYPTO: CryptoOp[] = [
  ...PUBLIC_KEY_EXPORT,
  ...["private::KeypairData", "public::KeyData"].map((receiver): CryptoOp => ({
    api: `keys::ssh_key::${receiver}().is_rsa`,
    operation: "other",
    protocol: "SSH",
    algorithm: [],
    note: "ssh-key 0.7 key-data enum predicate, re-exported by russh::keys::ssh_key. Checks the RSA variant; does not establish the result, key size or negotiated signature algorithm.",
  })),
  { "api": "keys::PrivateKey::random", "operation": "keygen", "function": "signature", "algorithm": [{ "from": 1, "names": { "Ed25519": ED25519, "MlDsa44Ed25519": MLDSA44_ED25519, "MlDsa87P384": MLDSA87_P384, "Rsa": RSA(4096) } }], "note": "ssh-key PrivateKey::random(rng, Algorithm): Ed25519, Ecdsa { curve }, Rsa { hash } (4096 bits), Dsa, MlDsa44Ed25519, MlDsa87P384 (ssh-key 0.7.0-rc.13 private.rs:623-653)" },
  { "api": "keys::load_secret_key", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0, "note": "reads a key file (keys/mod.rs:256)" },
  { "api": "keys::decode_secret_key", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0, "note": "OpenSSH, PKCS#5 or PKCS#8 text (keys/format/mod.rs:51)" },
  { "api": "keys::encode_pkcs8_pem", "operation": "key-export", "algorithm": [{ "fromKey": true }], "key": 0, "note": "writes an existing private key in PKCS#8 PEM format (keys/format/mod.rs)" },
  { "api": "keys::encode_pkcs8_pem_encrypted", "operation": "key-export", "algorithm": [{ "fromKey": true }], "key": 0, "note": "writes password-encrypted PKCS#8 PEM; the existing key determines the public-key algorithm (keys/format/mod.rs)" },
  { "api": "keys::load_public_key", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0 },
  { "api": "keys::parse_public_key_base64", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0 },
  { "api": "keys::load_openssh_certificate", "operation": "cert-parse", "algorithm": [{ "fromKey": true }], "key": 0 },
  { "api": "keys::PublicKey::from_openssh", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0, "note": "PublicKey re-exported from ssh-key; decodes the key and checks consistency of the algorithm labels, not a signature" },
  { "api": "keys::PublicKey::from_bytes", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0 },
  { "api": "keys::PrivateKey::from_openssh", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0 },
  { "api": "keys::PrivateKey::from_bytes", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0 },
  { "api": "keys::check_known_hosts", "operation": "other", "protocol": "SSH", "note": "matches the presented key against ~/.ssh/known_hosts; no signature verification" },
  { "api": "keys::check_known_hosts_path", "operation": "other", "protocol": "SSH", "note": "same host-key comparison using a specified file" },
  { "api": "keys::PrivateKeyWithHashAlg::new", "operation": "other", "function": "signature", "algorithm": [{ "fromKey": true }], "key": 0, "note": "arg 1 picks the RSA hash (None = ssh-rsa SHA-1); other keys ignore it (keys/key.rs)" },
  { "api": "Preferred::default", "operation": "tls-config", "function": "key_exchange", "protocol": "SSH", "algorithm": [{ "fixed": DEFAULTS }], "note": DEFAULTS_NOTE },
  { "api": "client::Config::default", "operation": "tls-config", "function": "key_exchange", "protocol": "SSH", "algorithm": [{ "fixed": DEFAULTS }], "note": "Config.preferred = Preferred::default() (client/mod.rs:2829)" },
  { "api": "server::Config::default", "operation": "tls-config", "function": "key_exchange", "protocol": "SSH", "algorithm": [{ "fixed": DEFAULTS }] },
  { "api": "client::GexParams::new", "operation": "tls-config", "function": "key_exchange", "protocol": "SSH", "keySize": 0, "note": "(min, preferred, max) DH group sizes in bits; min >= 2048 (client/mod.rs:2672-2716); default 3072 / 8192 / 8192" },
  { "api": "client::connect", "operation": "key-agreement", "function": "key_exchange", "protocol": "SSH", "note": "runs the negotiated kex with config.preferred" },
  { "api": "server::run", "operation": "key-agreement", "function": "key_exchange", "protocol": "SSH" },
  { "api": "client::Handle().authenticate_publickey", "operation": "sign", "function": "signature", "protocol": "SSH", "algorithm": [{ "fromKey": true }], "key": 1, "note": "method call: not reached by the Rust pass (not a METHOD_OP name)" },
  { api: "client::Handle().authenticate_openssh_cert", operation: "sign", function: "signature", protocol: "SSH", key: 1, algorithm: [{ fromKey: true }], note: "Attempts certificate-based user authentication using the supplied private key. A signature is produced if the server requests proof of possession." },
  { api: "client::Handle().best_supported_rsa_hash", operation: "other", function: "signature", protocol: "SSH", algorithm: [{ fixed: RSA(null) }], note: "Queries the remote server's signature algorithm advertisement for the preferred RSA hash; does not sign." },
  ...["keys::ssh_key::certificate", "keys::ssh_key::certificate::builder"].map((module): CryptoOp => ({
    api: `${module}::Builder().sign`, operation: "sign", function: "signature", protocol: "SSH",
    key: 0, algorithm: [{ fromKey: true }], note: "Signs an OpenSSH certificate with the supplied CA signer, not the subject key (ssh-key certificate/builder.rs).",
  })),
  { "api": "kex::MLKEM768X25519_SHA256", "operation": "kem", "function": "key_exchange", "protocol": "SSH", "algorithm": [{ "fixed": KEX_NAMES["MLKEM768X25519_SHA256"] as Asset }], "note": "a constant, not a call; read by the Rust pass when it sits in the statement of a russh call" },
  { "api": "russh_keys::key::KeyPair::generate_ed25519", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": ED25519 }], "note": "russh-keys 0.45 and older (key.rs:316)" },
  { "api": "russh_keys::key::KeyPair::generate_rsa", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": RSA(null) }], "keySize": 0, "note": "russh-keys 0.45 and older: generate_rsa(bits, SignatureHash) (key.rs:326)" },
  { "api": "russh_keys::key::KeyPair().sign_detached", "operation": "sign", "function": "signature", "algorithm": [{ "fromKey": true }], "note": "russh-keys 0.45 (key.rs:332). Not reached by the Rust pass" },
  { "api": "russh_keys::key::PublicKey().verify_detached", "operation": "verify", "function": "signature", "algorithm": [{ "fromKey": true }], "note": "russh-keys 0.45 (key.rs:191). Not reached by the Rust pass" },
  { "api": "russh_keys::load_secret_key", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0 },
  { "api": "russh_keys::decode_secret_key", "operation": "key-import", "algorithm": [{ "fromKey": true }], "key": 0 }
];

/**
 * russh: SSH client and server (and the `russh::keys` module, formerly the russh-keys crate). The default key
 * exchange offers the ML-KEM-768 + X25519 hybrid first; keys carry their own algorithm.
 *
 * ```ts
 * const crates = [...russh().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function russh() {
  return {
    /** The crates' security facts (`russh` and the older `russh_keys`), for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [
      { library: { name: "russh", ecosystem: "crates", modules: ["russh"], modeledFor: "0.65.x, 0.66.x" }, rust: RUST, crypto: CRYPTO },
      { library: { name: "russh-keys", ecosystem: "crates", modules: ["russh_keys"], modeledFor: "0.45.x - 0.49.x" }, rust: RUST_KEYS },
    ],
  };
}

export default russh;
