import type { Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const RSA2048: Asset = { family: "RSA", algorithm: "RSA", key_bits: 2048, function: "signature" };

const SECURITY: LibrarySecurity = {
  library: { name: "python-gnupg", ecosystem: "pypi", modules: ["gnupg"], modeledFor: "0.5.x" },
  types: { "GPG()": ["GPG"] },
  crypto: [
    { api: "GPG().gen_key_input", operation: "other", function: "signature", protocol: "OpenPGP", algorithm: [{ absent: [{ arg: -1, option: "key_type" }, { arg: -1, option: "key_curve" }], default: RSA2048, note: "Key-Type defaults to RSA and Key-Length to 2048 unless key_curve is passed (gnupg.py:2036-2038)" }], note: "builds the gpg gen-key script; gen_key runs it" },
    { api: "GPG().gen_key", operation: "keygen", function: "signature", protocol: "OpenPGP", algorithm: [{ fromKey: true }], note: "gpg generates the key described by the input string. gen_key_input's default is RSA 2048" },
    { api: "GPG().sign", operation: "sign", function: "signature", protocol: "OpenPGP", algorithm: [{ fromKey: true }], payload: { arg: 0, option: "message" }, note: "gpg signs; the key on the keyring decides the algorithm" },
    { api: "GPG().sign_file", operation: "sign", function: "signature", protocol: "OpenPGP", algorithm: [{ fromKey: true }], payload: { arg: 0, option: "fileobj_or_path" } },
    { api: "GPG().verify", operation: "verify", function: "signature", protocol: "OpenPGP", algorithm: [{ fromKey: true }] },
    { api: "GPG().verify_file", operation: "verify", function: "signature", protocol: "OpenPGP", algorithm: [{ fromKey: true }] },
    { api: "GPG().verify_data", operation: "verify", function: "signature", protocol: "OpenPGP", algorithm: [{ fromKey: true }] },
    { api: "GPG().encrypt", operation: "encrypt", function: "public_key_encryption", protocol: "OpenPGP", algorithm: [{ fromKey: true }], payload: { arg: 0, option: "data" }, note: "recipients are key ids. symmetric=True is a passphrase encrypt, not a public key (gnupg.py:2214)" },
    { api: "GPG().encrypt_file", operation: "encrypt", function: "public_key_encryption", protocol: "OpenPGP", algorithm: [{ fromKey: true }] },
    { api: "GPG().decrypt", operation: "decrypt", function: "public_key_encryption", protocol: "OpenPGP", algorithm: [{ fromKey: true }] },
    { api: "GPG().decrypt_file", operation: "decrypt", function: "public_key_encryption", protocol: "OpenPGP", algorithm: [{ fromKey: true }] },
  ],
  guards: ["GPG().verify", "GPG().verify_file", "GPG().verify_data"].map((api) => ({ api, as: "check" as const, proves: "authentication" as const, note: "gpg's verify result; a bad signature does not raise" })),
  inert: ["GPG", "ListKeys", "SearchKeys", "GenKey", "Sign", "Verify", "Crypt", "ImportResult"],
};

/**
 * python-gnupg 0.5 (`import gnupg`). A wrapper around the gpg binary. `gen_key_input()` defaults
 * to RSA 2048 unless `key_curve` is passed. `sign` / `verify` / `encrypt` / `decrypt` use whatever
 * key gpg has. No post-quantum algorithm is named in this package.
 */
export function pythonGnupg() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pythonGnupg;
