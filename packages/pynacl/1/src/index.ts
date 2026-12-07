import type { Arg, Asset, CryptoOp, CryptoOperation, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const ED25519: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };
const X25519: Asset = { family: "X25519", algorithm: "X25519", parameters: "X25519", key_bits: 256, function: "key_exchange" };
const fixed = (api: string, operation: CryptoOperation, a: Asset, extra: Partial<CryptoOp> = {}): CryptoOp => ({ api, operation, function: a.function, algorithm: [{ fixed: a }], ...extra });

/** `nacl.signing` (signing.py:59-250): Ed25519 only. */
const SIGNING: CryptoOp[] = [
  fixed("signing.SigningKey", "key-import", ED25519),
  fixed("signing.SigningKey.generate", "keygen", ED25519),
  ...["signing.SigningKey()", "signing.SigningKey.generate()"].flatMap((r) => [
    fixed(`${r}.sign`, "sign", ED25519, { payload: p(0, "message") }),
    fixed(`${r}.to_curve25519_private_key`, "other", X25519, { note: "the Ed25519 key converted to an X25519 key" }),
  ]),
  fixed("signing.VerifyKey", "key-import", ED25519),
  fixed("signing.VerifyKey().verify", "verify", ED25519, { payload: p(0, "smessage") }),
  fixed("signing.VerifyKey().to_curve25519_public_key", "other", X25519, { note: "the Ed25519 key converted to an X25519 key" }),
];

/** `nacl.public` (public.py): X25519 keys; `Box` and `SealedBox` encrypt with X25519 + XSalsa20-Poly1305. */
const PUBLIC: CryptoOp[] = [
  fixed("public.PrivateKey", "key-import", X25519),
  fixed("public.PrivateKey.generate", "keygen", X25519),
  fixed("public.PrivateKey.from_seed", "keygen", X25519),
  fixed("public.PublicKey", "key-import", X25519),
  fixed("public.Box", "key-agreement", X25519, { note: "X25519 between the two keys, then XSalsa20-Poly1305" }),
  fixed("public.Box().encrypt", "encrypt", X25519, { payload: p(0, "plaintext"), note: "X25519 shared key, XSalsa20-Poly1305" }),
  fixed("public.Box().decrypt", "decrypt", X25519, { note: "X25519 shared key, XSalsa20-Poly1305" }),
  fixed("public.Box().shared_key", "key-agreement", X25519),
  fixed("public.SealedBox", "other", X25519, { note: "an ephemeral X25519 key per message (crypto_box_seal)" }),
  fixed("public.SealedBox().encrypt", "encrypt", X25519, { payload: p(0, "plaintext"), note: "an ephemeral X25519 key per message (crypto_box_seal)" }),
  fixed("public.SealedBox().decrypt", "decrypt", X25519, { note: "crypto_box_seal_open with the recipient's X25519 key" }),
];

/** `nacl.bindings`: the libsodium functions (bindings/__init__.py:60-82,123-131,189-200,241-259). */
const B = "bindings";
const BINDINGS: CryptoOp[] = [
  ...["crypto_sign_keypair", "crypto_sign_seed_keypair"].map((n) => fixed(`${B}.${n}`, "keygen", ED25519)),
  fixed(`${B}.crypto_sign`, "sign", ED25519, { payload: p(0, "message") }),
  fixed(`${B}.crypto_sign_open`, "verify", ED25519, { payload: p(0, "signed") }),
  fixed(`${B}.crypto_sign_ed25519ph_final_create`, "sign", ED25519, { note: "Ed25519ph (pre-hashed)" }),
  fixed(`${B}.crypto_sign_ed25519ph_final_verify`, "verify", ED25519, { note: "Ed25519ph (pre-hashed)" }),
  ...["crypto_sign_ed25519_pk_to_curve25519", "crypto_sign_ed25519_sk_to_curve25519"].map((n) => fixed(`${B}.${n}`, "other", X25519, { note: "an Ed25519 key converted to X25519" })),
  ...["crypto_box_keypair", "crypto_box_seed_keypair", "crypto_kx_keypair", "crypto_kx_seed_keypair"].map((n) => fixed(`${B}.${n}`, "keygen", X25519)),
  ...["crypto_box", "crypto_box_easy", "crypto_box_seal"].map((n) => fixed(`${B}.${n}`, "encrypt", X25519, { note: "X25519 + XSalsa20-Poly1305" })),
  ...["crypto_box_open", "crypto_box_open_easy", "crypto_box_seal_open"].map((n) => fixed(`${B}.${n}`, "decrypt", X25519, { note: "X25519 + XSalsa20-Poly1305" })),
  ...["crypto_box_beforenm", "crypto_kx_client_session_keys", "crypto_kx_server_session_keys", "crypto_scalarmult", "crypto_scalarmult_base"].map((n) => fixed(`${B}.${n}`, "key-agreement", X25519)),
];

/** Secret-key boxes, AEADs, hashes, password hashing and randomness: outside a public-key inventory. */
const symmetric = (api: string): CryptoOp => ({ api, operation: "other", scope: "symmetric" });
const SYMMETRIC: CryptoOp[] = ["secret.SecretBox", "secret.Aead", "hash.sha256", "hash.sha512", "hash.blake2b", "hash.siphash24", "hash.siphashx24", "hashlib.blake2b", "hashlib.scrypt", "pwhash.str", "pwhash.verify", "pwhash.argon2id.str", "pwhash.argon2id.kdf", "pwhash.argon2i.str", "pwhash.argon2i.kdf", "pwhash.scrypt.str", "pwhash.scrypt.kdf", "utils.random", "utils.randombytes_deterministic"].map(symmetric);

const SECURITY: LibrarySecurity = {
  library: { name: "pynacl", ecosystem: "pypi", modules: ["nacl"], modeledFor: "1.x" },
  types: { "signing.SigningKey()": ["SigningKey"], "signing.VerifyKey()": ["VerifyKey"], "public.Box()": ["Box"], "public.SealedBox()": ["SealedBox"] },
  results: { "signing.SigningKey.generate": "signing.SigningKey()" },
  crypto: [...SIGNING, ...PUBLIC, ...BINDINGS, ...SYMMETRIC],
  inert: ["encoding", "exceptions", "utils.EncryptedMessage", "signing.SignedMessage"],
};

/**
 * PyNaCl 1 (`import nacl`): libsodium's fixed choices. `nacl.signing` is Ed25519, `nacl.public`
 * (`PrivateKey`, `Box`, `SealedBox`) is X25519 with XSalsa20-Poly1305, `nacl.bindings` exposes the
 * same primitives; `nacl.secret`, `nacl.hash` and `nacl.pwhash` are symmetric.
 */
export function pynacl() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pynacl;
