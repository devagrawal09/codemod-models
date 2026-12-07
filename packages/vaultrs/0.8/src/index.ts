import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const VAULT = "Transit uses a service-held key, which can be configured as exportable. vaultrs sends the request fields; an absent Option is not a client-side default. RSA key type alone does not fix the padding or hash";

const key = (name: string, asset: Asset, note: string) => ({ "pattern": `KeyType::${name}\\b`, "asset": asset, "note": note });

const RUST: RustCrate = {
  "crate": "vaultrs",
  "kind": "multi",
  "note": "vaultrs: a Vault HTTP client. Transit sign/encrypt and PKI issue use a key Vault holds. The client has no default algorithm of its own",
  "notPublicKey": "(^|::)(auth|aws|client|cubbyhole|database|error|identity|kv1|kv2|sys|token)(::|$)",
  "constants": [
    key("Ed25519", { "family": "EdDSA", "algorithm": "Ed25519", "parameters": "Ed25519", "key_bits": 256, "function": "signature" }, VAULT),
    key("EcdsaP256", { "family": "ECDSA", "algorithm": "ECDSA P-256", "parameters": "P-256", "key_bits": 256, "function": "signature" }, VAULT),
    key("EcdsaP384", { "family": "ECDSA", "algorithm": "ECDSA P-384", "parameters": "P-384", "key_bits": 384, "function": "signature" }, VAULT),
    key("EcdsaP521", { "family": "ECDSA", "algorithm": "ECDSA P-521", "parameters": "P-521", "key_bits": 521, "function": "signature" }, VAULT),
    key("Rsa2048", { "family": "RSA", "algorithm": "RSA", "key_bits": 2048, "function": "signature" }, VAULT),
    key("Rsa3072", { "family": "RSA", "algorithm": "RSA", "key_bits": 3072, "function": "signature" }, VAULT),
    key("Rsa4096", { "family": "RSA", "algorithm": "RSA", "key_bits": 4096, "function": "signature" }, VAULT),
    key("Aes256Gcm96", { "family": "AES", "algorithm": "AES-256-GCM", "key_bits": 256, "function": "other" }, "symmetric. Rust Default of KeyType (src/api/transit.rs:15-16); sent only if the caller sets the field")
  ]
};

const managed = (api: string, operation: CryptoOp["operation"]): CryptoOp => ({
  api,
  operation,
  managed: "the key is held by HashiCorp Vault: its type, size and rotation are Vault metadata, not code in this client",
  note: VAULT,
});

const CRYPTO: CryptoOp[] = [
  managed("transit::key::create", "keygen"),
  managed("transit::data::sign", "sign"),
  managed("transit::data::verify", "verify"),
  managed("transit::data::encrypt", "encrypt"),
  managed("transit::data::decrypt", "decrypt"),
  { api: "pki::cert::generate", operation: "sign", managed: "Vault's CA signs the role-defined certificate", note: "the request does not select a key_type; the response includes the generated leaf private key" },
  { api: "ssh::ca::sign", operation: "sign", managed: "Vault signs with its SSH CA key", note: "the request supplies the SSH public key to certify; the signer is the Vault SSH CA" },
];

/**
 * vaultrs 0.8: HashiCorp Vault client. Transit and PKI operations use a key Vault holds. The client
 * does not pick an algorithm unless the caller supplies the relevant request field or role.
 *
 * ```ts
 * const crates = [...vaultrs().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function vaultrs() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "vaultrs", ecosystem: "crates", modules: ["vaultrs"], modeledFor: "0.8.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default vaultrs;
