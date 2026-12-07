import type { Asset, CryptoOp, CryptoOperation, LibrarySecurity } from "@codemod-models/security-facts-1";

const ED25519: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };
const X25519: Asset = { family: "X25519", algorithm: "X25519", parameters: "X25519", key_bits: 256, function: "key_exchange" };
/** Scalar multiplication and point arithmetic on edwards25519 and ristretto255: discrete-log primitives for protocols built on them (PAKE, OPRF, threshold signatures). */
const EDWARDS25519: Asset = { family: "ECDH", algorithm: "edwards25519 group operation", parameters: "edwards25519", key_bits: 256, function: "key_exchange" };
const RISTRETTO255: Asset = { family: "ECDH", algorithm: "ristretto255 group operation", parameters: "ristretto255", key_bits: 256, function: "key_exchange" };
/** X-Wing: the hybrid KEM of ML-KEM-768 and X25519. `crypto_kem_*` without a name is X-Wing in this release (its key pairs carry keyType "xwing"). */
const XWING: Asset = { family: "ML-KEM", algorithm: "X-Wing", parameters: "X25519+ML-KEM-768", key_bits: null, function: "key_exchange" };
const MLKEM768: Asset = { family: "ML-KEM", algorithm: "ML-KEM-768", parameters: "ML-KEM-768", key_bits: null, function: "key_exchange" };

const fixed = (operation: CryptoOperation, asset: Asset, note?: string) => (api: string): CryptoOp => ({ api, operation, algorithm: [{ fixed: asset }], ...(note ? { note } : {}) });
const symmetric = (note: string) => (api: string): CryptoOp => ({ api, operation: "other", scope: "symmetric", note });

const SECURITY: LibrarySecurity = {
  library: {
    name: "libsodium-wrappers",
    ecosystem: "npm",
    modules: ["libsodium-wrappers"],
    modeledFor: "0.8.x",
  },
  crypto: [
    // Ed25519 signatures.
    ...[
      "crypto_sign",
      "crypto_sign_detached",
      "crypto_sign_final_create"
    ].map(fixed("sign", ED25519)),
    ...[
      "crypto_sign_final_verify",
      "crypto_sign_open",
      "crypto_sign_verify_detached"
    ].map(fixed("verify", ED25519)),
    ...[
      "crypto_sign_keypair"
    ].map(fixed("keygen", ED25519)),
    ...[
      "crypto_sign_seed_keypair"
    ].map(fixed("key-import", ED25519, "a key pair derived from a seed")),
    ...[
      "crypto_sign_ed25519_sk_to_pk",
      "crypto_sign_ed25519_sk_to_seed"
    ].map(fixed("key-export", ED25519)),
    ...[
      "crypto_sign_ed25519_pk_to_curve25519",
      "crypto_sign_ed25519_sk_to_curve25519"
    ].map(fixed("keygen", X25519, "converts an Ed25519 key to its X25519 key")),
    // crypto_box: X25519, then XSalsa20-Poly1305; crypto_box_seal uses an ephemeral X25519 key.
    ...[
      "crypto_box_detached",
      "crypto_box_easy",
      "crypto_box_seal"
    ].map(fixed("encrypt", X25519, "X25519 key agreement, then XSalsa20-Poly1305")),
    ...[
      "crypto_box_open_detached",
      "crypto_box_open_easy",
      "crypto_box_seal_open"
    ].map(fixed("decrypt", X25519, "X25519 key agreement, then XSalsa20-Poly1305")),
    ...[
      "crypto_box_keypair"
    ].map(fixed("keygen", X25519)),
    ...[
      "crypto_box_seed_keypair"
    ].map(fixed("key-import", X25519, "a key pair derived from a seed")),
    ...[
      "crypto_box_beforenm"
    ].map(fixed("key-agreement", X25519)),
    // crypto_box_curve25519xchacha20poly1305: X25519, then XChaCha20-Poly1305.
    ...[
      "crypto_box_curve25519xchacha20poly1305_detached",
      "crypto_box_curve25519xchacha20poly1305_easy",
      "crypto_box_curve25519xchacha20poly1305_seal"
    ].map(fixed("encrypt", X25519, "X25519 key agreement, then XChaCha20-Poly1305")),
    ...[
      "crypto_box_curve25519xchacha20poly1305_open_detached",
      "crypto_box_curve25519xchacha20poly1305_open_easy",
      "crypto_box_curve25519xchacha20poly1305_seal_open"
    ].map(fixed("decrypt", X25519, "X25519 key agreement, then XChaCha20-Poly1305")),
    ...[
      "crypto_box_curve25519xchacha20poly1305_keypair"
    ].map(fixed("keygen", X25519)),
    ...[
      "crypto_box_curve25519xchacha20poly1305_seed_keypair"
    ].map(fixed("key-import", X25519, "a key pair derived from a seed")),
    ...[
      "crypto_box_curve25519xchacha20poly1305_beforenm"
    ].map(fixed("key-agreement", X25519)),
    // crypto_kx and crypto_scalarmult: X25519.
    ...[
      "crypto_kx_keypair"
    ].map(fixed("keygen", X25519)),
    ...[
      "crypto_kx_seed_keypair"
    ].map(fixed("key-import", X25519, "a key pair derived from a seed")),
    ...[
      "crypto_kx_client_session_keys",
      "crypto_kx_server_session_keys"
    ].map(fixed("key-agreement", X25519, "X25519, then BLAKE2b-512 of the shared point and both public keys")),
    ...[
      "crypto_scalarmult",
      "crypto_scalarmult_base"
    ].map(fixed("key-agreement", X25519)),
    // edwards25519 and ristretto255 group operations.
    ...[
      "crypto_scalarmult_ed25519",
      "crypto_scalarmult_ed25519_base",
      "crypto_scalarmult_ed25519_base_noclamp",
      "crypto_scalarmult_ed25519_noclamp"
    ].map(fixed("key-agreement", EDWARDS25519, "scalar multiplication on edwards25519")),
    ...[
      "crypto_scalarmult_ristretto255",
      "crypto_scalarmult_ristretto255_base"
    ].map(fixed("key-agreement", RISTRETTO255, "scalar multiplication on ristretto255")),
    ...[
      "crypto_core_ed25519_add",
      "crypto_core_ed25519_from_hash",
      "crypto_core_ed25519_from_uniform",
      "crypto_core_ed25519_is_valid_point",
      "crypto_core_ed25519_random",
      "crypto_core_ed25519_scalar_add",
      "crypto_core_ed25519_scalar_complement",
      "crypto_core_ed25519_scalar_invert",
      "crypto_core_ed25519_scalar_mul",
      "crypto_core_ed25519_scalar_negate",
      "crypto_core_ed25519_scalar_random",
      "crypto_core_ed25519_scalar_reduce",
      "crypto_core_ed25519_scalar_sub",
      "crypto_core_ed25519_sub"
    ].map(fixed("other", { ...EDWARDS25519, function: "other" }, "edwards25519 point or scalar arithmetic")),
    ...[
      "crypto_core_ristretto255_add",
      "crypto_core_ristretto255_from_hash",
      "crypto_core_ristretto255_is_valid_point",
      "crypto_core_ristretto255_random",
      "crypto_core_ristretto255_scalar_add",
      "crypto_core_ristretto255_scalar_complement",
      "crypto_core_ristretto255_scalar_invert",
      "crypto_core_ristretto255_scalar_mul",
      "crypto_core_ristretto255_scalar_negate",
      "crypto_core_ristretto255_scalar_random",
      "crypto_core_ristretto255_scalar_reduce",
      "crypto_core_ristretto255_scalar_sub",
      "crypto_core_ristretto255_sub"
    ].map(fixed("other", { ...RISTRETTO255, function: "other" }, "ristretto255 point or scalar arithmetic")),
    // crypto_kem: X-Wing (the default primitive) and ML-KEM-768.
    ...[
      "crypto_kem_keypair",
      "crypto_kem_xwing_keypair"
    ].map(fixed("keygen", XWING)),
    ...[
      "crypto_kem_seed_keypair",
      "crypto_kem_xwing_seed_keypair"
    ].map(fixed("key-import", XWING, "a key pair derived from a seed")),
    ...[
      "crypto_kem_dec",
      "crypto_kem_enc",
      "crypto_kem_xwing_dec",
      "crypto_kem_xwing_enc",
      "crypto_kem_xwing_enc_deterministic"
    ].map(fixed("kem", XWING)),
    ...[
      "crypto_kem_mlkem768_keypair"
    ].map(fixed("keygen", MLKEM768)),
    ...[
      "crypto_kem_mlkem768_seed_keypair"
    ].map(fixed("key-import", MLKEM768, "a key pair derived from a seed")),
    ...[
      "crypto_kem_mlkem768_dec",
      "crypto_kem_mlkem768_enc",
      "crypto_kem_mlkem768_enc_deterministic"
    ].map(fixed("kem", MLKEM768)),
    // Not public-key cryptography.
    ...[
      "crypto_sign_init",
      "crypto_sign_update"
    ].map(symmetric("hashes the message for crypto_sign_final_create / crypto_sign_final_verify (Ed25519ph)")),
    ...[
      "crypto_box_curve25519xchacha20poly1305_detached_afternm",
      "crypto_box_curve25519xchacha20poly1305_easy_afternm",
      "crypto_box_curve25519xchacha20poly1305_open_detached_afternm",
      "crypto_box_curve25519xchacha20poly1305_open_easy_afternm",
      "crypto_box_easy_afternm",
      "crypto_box_open_easy_afternm"
    ].map(symmetric("encrypts or decrypts with a shared key precomputed by beforenm")),
    ...[
      "crypto_aead_aegis128l_decrypt",
      "crypto_aead_aegis128l_decrypt_detached",
      "crypto_aead_aegis128l_encrypt",
      "crypto_aead_aegis128l_encrypt_detached",
      "crypto_aead_aegis128l_keygen",
      "crypto_aead_aegis256_decrypt",
      "crypto_aead_aegis256_decrypt_detached",
      "crypto_aead_aegis256_encrypt",
      "crypto_aead_aegis256_encrypt_detached",
      "crypto_aead_aegis256_keygen",
      "crypto_aead_chacha20poly1305_decrypt",
      "crypto_aead_chacha20poly1305_decrypt_detached",
      "crypto_aead_chacha20poly1305_encrypt",
      "crypto_aead_chacha20poly1305_encrypt_detached",
      "crypto_aead_chacha20poly1305_ietf_decrypt",
      "crypto_aead_chacha20poly1305_ietf_decrypt_detached",
      "crypto_aead_chacha20poly1305_ietf_encrypt",
      "crypto_aead_chacha20poly1305_ietf_encrypt_detached",
      "crypto_aead_chacha20poly1305_ietf_keygen",
      "crypto_aead_chacha20poly1305_keygen",
      "crypto_aead_xchacha20poly1305_ietf_decrypt",
      "crypto_aead_xchacha20poly1305_ietf_decrypt_detached",
      "crypto_aead_xchacha20poly1305_ietf_encrypt",
      "crypto_aead_xchacha20poly1305_ietf_encrypt_detached",
      "crypto_aead_xchacha20poly1305_ietf_keygen",
      "crypto_core_hchacha20",
      "crypto_core_hsalsa20",
      "crypto_ipcrypt_decrypt",
      "crypto_ipcrypt_encrypt",
      "crypto_ipcrypt_keygen",
      "crypto_ipcrypt_nd_decrypt",
      "crypto_ipcrypt_nd_encrypt",
      "crypto_ipcrypt_nd_keygen",
      "crypto_ipcrypt_ndx_decrypt",
      "crypto_ipcrypt_ndx_encrypt",
      "crypto_ipcrypt_ndx_keygen",
      "crypto_ipcrypt_pfx_decrypt",
      "crypto_ipcrypt_pfx_encrypt",
      "crypto_ipcrypt_pfx_keygen",
      "crypto_secretbox_detached",
      "crypto_secretbox_easy",
      "crypto_secretbox_keygen",
      "crypto_secretbox_open_detached",
      "crypto_secretbox_open_easy",
      "crypto_secretstream_xchacha20poly1305_init_pull",
      "crypto_secretstream_xchacha20poly1305_init_push",
      "crypto_secretstream_xchacha20poly1305_keygen",
      "crypto_secretstream_xchacha20poly1305_pull",
      "crypto_secretstream_xchacha20poly1305_push",
      "crypto_secretstream_xchacha20poly1305_rekey",
      "crypto_stream_chacha20",
      "crypto_stream_chacha20_ietf_xor",
      "crypto_stream_chacha20_ietf_xor_ic",
      "crypto_stream_chacha20_keygen",
      "crypto_stream_chacha20_xor",
      "crypto_stream_chacha20_xor_ic",
      "crypto_stream_keygen",
      "crypto_stream_xchacha20_keygen",
      "crypto_stream_xchacha20_xor",
      "crypto_stream_xchacha20_xor_ic"
    ].map(symmetric("symmetric encryption")),
    ...[
      "crypto_auth",
      "crypto_auth_hmacsha256",
      "crypto_auth_hmacsha256_final",
      "crypto_auth_hmacsha256_init",
      "crypto_auth_hmacsha256_keygen",
      "crypto_auth_hmacsha256_update",
      "crypto_auth_hmacsha256_verify",
      "crypto_auth_hmacsha512",
      "crypto_auth_hmacsha512256",
      "crypto_auth_hmacsha512256_final",
      "crypto_auth_hmacsha512256_init",
      "crypto_auth_hmacsha512256_keygen",
      "crypto_auth_hmacsha512256_update",
      "crypto_auth_hmacsha512256_verify",
      "crypto_auth_hmacsha512_final",
      "crypto_auth_hmacsha512_init",
      "crypto_auth_hmacsha512_keygen",
      "crypto_auth_hmacsha512_update",
      "crypto_auth_hmacsha512_verify",
      "crypto_auth_keygen",
      "crypto_auth_verify",
      "crypto_onetimeauth",
      "crypto_onetimeauth_final",
      "crypto_onetimeauth_init",
      "crypto_onetimeauth_keygen",
      "crypto_onetimeauth_update",
      "crypto_onetimeauth_verify"
    ].map(symmetric("message authentication code")),
    ...[
      "crypto_generichash",
      "crypto_generichash_blake2b_salt_personal",
      "crypto_generichash_final",
      "crypto_generichash_init",
      "crypto_generichash_keygen",
      "crypto_generichash_update",
      "crypto_hash",
      "crypto_hash_sha256",
      "crypto_hash_sha256_final",
      "crypto_hash_sha256_init",
      "crypto_hash_sha256_update",
      "crypto_hash_sha3256",
      "crypto_hash_sha3256_final",
      "crypto_hash_sha3256_init",
      "crypto_hash_sha3256_update",
      "crypto_hash_sha3512",
      "crypto_hash_sha3512_final",
      "crypto_hash_sha3512_init",
      "crypto_hash_sha3512_update",
      "crypto_hash_sha512",
      "crypto_hash_sha512_final",
      "crypto_hash_sha512_init",
      "crypto_hash_sha512_update",
      "crypto_shorthash",
      "crypto_shorthash_keygen",
      "crypto_shorthash_siphashx24",
      "crypto_xof_shake128",
      "crypto_xof_shake128_init",
      "crypto_xof_shake128_init_with_domain",
      "crypto_xof_shake128_squeeze",
      "crypto_xof_shake128_update",
      "crypto_xof_shake256",
      "crypto_xof_shake256_init",
      "crypto_xof_shake256_init_with_domain",
      "crypto_xof_shake256_squeeze",
      "crypto_xof_shake256_update",
      "crypto_xof_turboshake128",
      "crypto_xof_turboshake128_init",
      "crypto_xof_turboshake128_init_with_domain",
      "crypto_xof_turboshake128_squeeze",
      "crypto_xof_turboshake128_update",
      "crypto_xof_turboshake256",
      "crypto_xof_turboshake256_init",
      "crypto_xof_turboshake256_init_with_domain",
      "crypto_xof_turboshake256_squeeze",
      "crypto_xof_turboshake256_update"
    ].map(symmetric("hash")),
    ...[
      "crypto_kdf_derive_from_key",
      "crypto_kdf_keygen",
      "crypto_pwhash",
      "crypto_pwhash_scryptsalsa208sha256",
      "crypto_pwhash_scryptsalsa208sha256_ll",
      "crypto_pwhash_scryptsalsa208sha256_str",
      "crypto_pwhash_scryptsalsa208sha256_str_verify",
      "crypto_pwhash_str",
      "crypto_pwhash_str_needs_rehash",
      "crypto_pwhash_str_verify"
    ].map(symmetric("password hashing or key derivation")),
    ...[
      "randombytes_buf",
      "randombytes_buf_deterministic",
      "randombytes_close",
      "randombytes_random",
      "randombytes_set_implementation",
      "randombytes_stir",
      "randombytes_uniform"
    ].map(symmetric("random numbers")),
    ...[
      "compare",
      "memcmp"
    ].map(symmetric("a constant-time comparison of two byte arrays")),
  ],
  inert: [
    "add",
    "crypto_kem_primitive",
    "from_base64",
    "from_hex",
    "from_string",
    "increment",
    "is_zero",
    "memzero",
    "pad",
    "sodium_bin2ip",
    "sodium_ip2bin",
    "sodium_version_string",
    "symbols",
    "to_base64",
    "to_hex",
    "to_string",
    "unpad"
  ],
};

/**
 * libsodium-wrappers 0.8. Every algorithm is fixed by the function's name: `crypto_sign_*` is Ed25519;
 * `crypto_box_*`, `crypto_kx_*` and `crypto_scalarmult*` are X25519; `crypto_kem_*` is X-Wing (ML-KEM-768 with
 * X25519) and `crypto_kem_mlkem768_*` is ML-KEM-768. Secret-key encryption, MACs, hashes, password hashing and random
 * numbers are not public-key operations.
 */
export function libsodiumWrappers() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default libsodiumWrappers;
