import type { Asset, ConfigSwitch, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const VAULT = "Transit uses a service-held key, which can be configured as exportable. vaultrs sends the request fields; a missing option defers to Vault configuration and server defaults. RSA key type alone does not fix the padding or hash";
const TLS = "HTTPS is delegated to reqwest: rustls by default, or the feature-selected native backend. TLS versions and algorithms are not fixed by vaultrs";
const VERIFY = "false passes tls_danger_accept_invalid_certs(true) to reqwest; omitted uses VAULT_SKIP_VERIFY (0, f, false mean verify, case-insensitive; any other readable value disables verification). If unset, verification is on for HTTPS";

const key = (name: string, asset: Asset, note: string) => ({
  pattern: `^vaultrs::transit::(?:key::(?:create|import)|data::encrypt)\\s[\\s\\S]*\\bKeyType::${name}\\b`,
  asset,
  note,
});

const signature = (name: string, algorithm: string) => ({
  pattern: `^vaultrs::transit::data::(?:sign|verify)\\s[\\s\\S]*\\bSignatureAlgorithm::${name}\\b`,
  asset: { family: "RSA", algorithm, key_bits: null, function: "signature" } satisfies Asset,
  note: "this request option selects RSA padding, not the managed key or the digest",
});

const RUST: RustCrate = {
  "crate": "vaultrs",
  "kind": "multi",
  "note": `vaultrs: Transit, PKI and SSH CA operations are performed remotely. ${TLS}`,
  "notPublicKey": [
    "(^|::)(auth|aws|cubbyhole|database|error|identity|kv1|kv2|sys|token)(::|$)",
    "^vaultrs::client::(?!VaultClientSettingsBuilder(?:::|$)|VaultClient::new$)",
    "^vaultrs::client::VaultClientSettingsBuilder::(?!default$|build$|address$|proxy$|verify$|ca_certs$|identity$)",
    "^vaultrs::api::(?:pki|ssh|transit)::(?:requests|responses)(::|$)",
    "^vaultrs::ssh::(?!ca(?:::|$))",
    "^vaultrs::transit::(cache|generate|key::(list|delete|update|trim))(::|$)",
  ].join("|"),
  "exports": [
    "client::VaultClient", "client::VaultClientSettings", "client::VaultClientSettingsBuilder",
    "api::transit::KeyType", "pki", "ssh", "transit",
  ],
  "constants": [
    key("Ed25519", { "family": "EdDSA", "algorithm": "Ed25519", "parameters": "Ed25519", "key_bits": 256, "function": "signature" }, VAULT),
    key("EcdsaP256", { "family": "ECDSA", "algorithm": "ECDSA P-256", "parameters": "P-256", "key_bits": 256, "function": "signature" }, VAULT),
    key("EcdsaP384", { "family": "ECDSA", "algorithm": "ECDSA P-384", "parameters": "P-384", "key_bits": 384, "function": "signature" }, VAULT),
    key("EcdsaP521", { "family": "ECDSA", "algorithm": "ECDSA P-521", "parameters": "P-521", "key_bits": 521, "function": "signature" }, VAULT),
    key("Rsa2048", { "family": "RSA", "algorithm": "RSA", "key_bits": 2048, "function": "signature" }, VAULT),
    key("Rsa3072", { "family": "RSA", "algorithm": "RSA", "key_bits": 3072, "function": "signature" }, VAULT),
    key("Rsa4096", { "family": "RSA", "algorithm": "RSA", "key_bits": 4096, "function": "signature" }, VAULT),
    signature("Pss", "RSA-PSS"),
    signature("Pkcs1v15", "RSASSA-PKCS1-v1_5"),
  ]
};

const managed = (api: string, operation: CryptoOp["operation"], protocol?: string): CryptoOp => ({
  api,
  operation,
  protocol,
  managed: "the operation runs on HashiCorp Vault; a key managed by Vault has type, size and rotation in service metadata",
  note: VAULT,
});

const tls = (api: string, note: string): CryptoOp => ({
  api, operation: "tls-config", function: "key_exchange", protocol: "TLS", note,
});

const SWITCHES: ConfigSwitch[] = [{
  api: "client::VaultClientSettingsBuilder().verify",
  arg: 0,
  concern: "tls-verify",
  unsafe: [false],
  note: VERIFY,
}];

const CRYPTO: CryptoOp[] = [
  tls("client::VaultClient::new", TLS),
  tls("client::VaultClientSettingsBuilder::default", "Defaults are applied by the builder when built, not when created"),
  tls("client::VaultClientSettingsBuilder().build", "An explicit value overrides that field's environment fallback"),
  tls("client::VaultClientSettingsBuilder().address", "Uses VAULT_ADDR if omitted, otherwise defaults to http://127.0.0.1:8200 (no TLS)"),
  tls("client::VaultClientSettingsBuilder().proxy", "Optional, no builder default proxy URL"),
  tls(SWITCHES[0]!.api, VERIFY),
  tls("client::VaultClientSettingsBuilder().ca_certs", "HTTPS merges user PEM CAs with reqwest trust. If omitted, use VAULT_CACERT and entries in VAULT_CAPATH, otherwise no added certificates"),
  tls("client::VaultClientSettingsBuilder().identity", "Optional reqwest client identity; the rustls feature can load PEM with VAULT_CLIENT_CERT and VAULT_CLIENT_KEY if both are set"),
  managed("transit::key::create", "keygen"),
  managed("transit::key::rotate", "keygen"),
  {
    ...managed("transit::key::import", "key-import"),
    note: "ImportKeyRequest.key_type is non-optional. If not overridden on the builder it serializes KeyType::default() (symmetric AES-256-GCM); other key options may be absent",
  },
  managed("transit::key::import_version", "key-import"),
  managed("transit::key::restore", "key-import"),
  managed("transit::key::backup", "key-export"),
  managed("transit::key::export", "key-export"),
  managed("transit::wrapping_key::get", "key-export"),
  managed("transit::data::sign", "sign"),
  managed("transit::data::verify", "verify"),
  managed("transit::data::encrypt", "encrypt"),
  managed("transit::data::decrypt", "decrypt"),
  managed("transit::data::rewrap", "encrypt"),
  { api: "pki::cert::generate", operation: "sign", protocol: "X.509", managed: "Vault's CA signs the role-defined certificate", note: "the request does not select a key_type; the response includes the generated leaf private key" },
  managed("pki::cert::ca::generate", "keygen", "X.509"),
  managed("pki::cert::ca::sign", "sign", "X.509"),
  managed("pki::cert::ca::sign_intermediate", "sign", "X.509"),
  managed("pki::cert::ca::sign_self_issued", "sign", "X.509"),
  managed("pki::cert::ca::submit", "key-import", "X.509"),
  managed("pki::cert::ca::int::generate", "keygen", "X.509"),
  managed("pki::cert::ca::int::set_signed", "key-import", "X.509"),
  managed("pki::cert::ca::int::cross_sign", "sign", "X.509"),
  managed("pki::issuer::sign_intermediate", "sign", "X.509"),
  managed("pki::issuer::import", "key-import", "X.509"),
  managed("pki::issuer::int::generate", "keygen", "X.509"),
  {
    ...managed("pki::role::set", "other", "X.509"),
    note: "sets Vault PKI role policy, including optional key_type and key_bits; does not itself create or sign a key",
  },
  managed("ssh::ca::generate", "keygen", "SSH"),
  managed("ssh::ca::set", "key-import", "SSH"),
  managed("ssh::ca::read", "key-export", "SSH"),
  { api: "ssh::ca::sign", operation: "sign", protocol: "SSH", managed: "Vault signs with its SSH CA key", note: "the request supplies the SSH public key to certify; the signer is the Vault SSH CA" },
  {
    ...managed("ssh::role::set", "other", "SSH"),
    note: "sets Vault SSH role policy, including optional algorithm_signer and allowed_user_key_lengths; does not itself sign",
  },
];

/**
 * vaultrs 0.8: HashiCorp Vault client with remote Transit, PKI and SSH CA operations
 * and reqwest transport settings. It does not perform those cryptographic operations locally.
 *
 * ```ts
 * const crates = [...vaultrs().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function vaultrs() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "vaultrs", ecosystem: "crates", modules: ["vaultrs"], modeledFor: "0.8.x" }, rust: RUST, crypto: CRYPTO, switches: SWITCHES }],
  };
}

export default vaultrs;
