# @codemod-models/libsodium-wrappers-0.8

libsodium-wrappers 0.8: crypto_sign is Ed25519, crypto_box, crypto_kx and crypto_scalarmult are X25519, crypto_kem is X-Wing (ML-KEM-768 with X25519) and crypto_kem_mlkem768 is ML-KEM-768; secret-key, hash and random APIs are not public-key operations.

`libsodiumWrappers().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**, each fixed by the function's name:
  - Ed25519: `crypto_sign`, `crypto_sign_detached`, `crypto_sign_final_create` (sign); `crypto_sign_open`, `crypto_sign_verify_detached`, `crypto_sign_final_verify` (verify); `crypto_sign_keypair`, `crypto_sign_seed_keypair`; `crypto_sign_ed25519_sk_to_pk` / `_sk_to_seed` (export); `crypto_sign_ed25519_pk_to_curve25519` / `_sk_to_curve25519` (to an X25519 key).
  - X25519: `crypto_box_easy`, `crypto_box_detached`, `crypto_box_seal` and their `open` forms (X25519 then XSalsa20-Poly1305), the same for `crypto_box_curve25519xchacha20poly1305_*` (XChaCha20-Poly1305), `crypto_box_beforenm`, the key pairs; `crypto_kx_*`; `crypto_scalarmult`, `crypto_scalarmult_base`.
  - edwards25519 and ristretto255 group operations: `crypto_scalarmult_ed25519*`, `crypto_scalarmult_ristretto255*` (key agreement), `crypto_core_ed25519_*`, `crypto_core_ristretto255_*` (point and scalar arithmetic).
  - Post-quantum: `crypto_kem_keypair`, `crypto_kem_seed_keypair`, `crypto_kem_enc`, `crypto_kem_dec` and `crypto_kem_xwing_*` are X-Wing, family ML-KEM (the hybrid of ML-KEM-768 and X25519); `crypto_kem_mlkem768_*` is ML-KEM-768.
- **Defaults**: `crypto_kem_*` without a primitive in its name is X-Wing in 0.8.4: its key pairs carry `keyType: "xwing"` (`dist/modules/libsodium-wrappers.js`, the functions behind `crypto_kem_keypair` and `crypto_kem_seed_keypair`).
- **Not public-key operations**: `crypto_box_*_afternm` (a precomputed shared key), `crypto_sign_init` / `crypto_sign_update`, `crypto_secretbox_*`, `crypto_aead_*`, `crypto_secretstream_*`, `crypto_stream_*`, `crypto_ipcrypt_*`, `crypto_core_hchacha20` / `hsalsa20`, `crypto_auth*`, `crypto_onetimeauth*`, `crypto_generichash*`, `crypto_hash*`, `crypto_shorthash*`, `crypto_xof_*`, `crypto_pwhash*`, `crypto_kdf_*`, `randombytes_*`, `memcmp` and `compare` (constant-time comparison). Encoding helpers (`to_base64`, `from_hex`, `pad` ...), `crypto_kem_primitive` and `sodium_version_string` are inert.
- The table is every function name in the build's export list (`dist/modules/libsodium-wrappers.js`) and in `dist/modules/libsodium-wrappers.d.ts`.
- Verified against libsodium-wrappers 0.8.4 (`dist/modules/libsodium-wrappers.d.ts`, `dist/modules/libsodium-wrappers.js`, README.md); see `docs/security-models/verification/crypto-tier2.json`.

It knows only `libsodium-wrappers`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
