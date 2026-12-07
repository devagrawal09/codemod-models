# @codemod-models/openpgp-6

OpenPGP.js 6: `generateKey({ type, curve, rsaBits })` fixes the key algorithm; encrypt, decrypt, sign and verify use the keys passed in.

`openpgp().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `generateKey` (`curve`, then `type`, read with the library's tables; `rsaBits` for RSA); `readKey`, `readKeys`, `readPrivateKey`, `readPrivateKeys` (the key data decides); `encrypt` (`encryptionKeys`), `decrypt` (`decryptionKeys`), `sign` (`signingKeys`), `verify` (`verificationKeys`), `encryptSessionKey`, `decryptSessionKeys`, `reformatKey`, `revokeKey`: the keys decide, followed to a `generateKey` in reach.
- **Key tables**: `curve` `nistP256`/`nistP384`/`nistP521` (and the deprecated `p256`/`p384`/`p521`), `secp256k1`, `brainpoolP256r1`/`P384r1`/`P512r1` are an ECDSA primary key with an ECDH subkey; `ed25519Legacy`/`curve25519Legacy` (and `ed25519`/`curve25519`) are legacy EdDSA Ed25519 with ECDH Curve25519. `type` `rsa` is RSA, `curve25519` Ed25519 + X25519, `curve448` Ed448 + X448, `ecc` without a curve the legacy Curve25519 pair.
- **Defaults recorded** (in the note of `generateKey`): without `type` and `curve`, OpenPGP.js 6 makes a legacy EdDSA Ed25519 primary key with an ECDH Curve25519 subkey, or Ed25519/X25519 v6 keys when `config.v6Keys` is set (`dist/node/openpgp.mjs:18740-18750`; `v6Keys` is false by default, `openpgp.mjs:1566`); `rsaBits` defaults to 4096 (`openpgp.mjs:18740`), at least `config.minRSABits` 2047 (`openpgp.mjs:1654`). A `generateKey` call with no `type` and no `curve` stays `needs_validation` with that note, because `config.v6Keys` may be set elsewhere.
- **Post-quantum**: none usable. `dist/types/enums.d.ts:77,93-94` lists `pqc_mlkem_x25519` (105) and `pqc_mldsa_ed25519` (107), but the 6.3.3 runtime (`dist/node/openpgp.mjs`, `dist/openpgp.mjs`) has no ML-KEM or ML-DSA code and `generateKey` rejects any `type` other than `ecc`, `rsa`, `curve25519`, `curve448` (`openpgp.mjs:15667-15669`), so no post-quantum fact is listed.
- **Out of scope**: `generateSessionKey`, `encryptKey`, `decryptKey` (symmetric: session keys and passphrase protection); `readMessage`, `createMessage`, `readCleartextMessage`, `createCleartextMessage`, `readSignature` and `enums.*` are inert. Methods of `Key`, `Message` and packet classes are not in the table.
- One major only: 6 is both the latest and the most-used major (api.npmjs.org last-week downloads, 2026-12-06). OpenPGP.js 5 (the next most used) defaults `generateKey` to `type: 'ecc'`, `curve: 'curve25519'` and `rsaBits: 4096` and has no v6 keys (openpgp 5.11.3 `dist/node/openpgp.mjs:30911`); it is not modeled.
- Verified against openpgp 6.3.3 (`dist/types/index.d.ts`, `dist/types/enums.d.ts`, `dist/node/openpgp.mjs`); see `docs/security-models/verification/crypto-tier2.json`.

It knows only `openpgp` (and `openpgp/lightweight`, a specifier under it). Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` calls each API path in the table, plus aliased named imports: it checks that each API path is reached from code of the documented shape. It does not check that the table is complete.
