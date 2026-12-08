# @codemod-models/russh-0.66

russh: SSH client and server, with `russh::keys` (formerly the russh-keys crate). The default key exchange offers the ML-KEM-768 + X25519 hybrid first; keys carry their own algorithm.

```ts
import { russh } from "@codemod-models/russh-0.66";
const crates = russh().security(); // two entries: `russh` and the older `russh_keys`
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`), for two `use` roots: `russh` (0.65 / 0.66, keys under `russh::keys`) and `russh_keys` (the separate crate, 0.38-0.49). Both are `multi`: constants tried in order on the call's path and statement.

**Library defaults** (`src/negotiation.rs:168-193,248-283` in 0.66.1; the same kex order in 0.65.4):

| list | default, most preferred first |
| --- | --- |
| kex | `mlkem768x25519-sha256` (hybrid ML-KEM-768 + X25519, default feature `kex-mlkem`), `curve25519-sha256`, `curve25519-sha256@libssh.org`, `diffie-hellman-group-exchange-sha256`, `diffie-hellman-group18/17/16/15-sha512`, `diffie-hellman-group14-sha256` |
| host / user keys | Ed25519, ECDSA P-256 / P-384 / P-521, RSA (`rsa-sha2-512`, `rsa-sha2-256`, `ssh-rsa`), then `ssh-mldsa44-ed25519`, `ssh-mldsa87-p384` (0.66, default feature `key-mldsa`) |
| DH group exchange (client) | `GexParams` min 3072, preferred 8192, max 8192; `GexParams::new` refuses a minimum below 2048 (`src/client/mod.rs:2663-2784`) |
| RSA key generation | `PrivateKey::random(rng, Algorithm::Rsa { .. })` makes 4096-bit keys (ssh-key 0.7.0-rc.13 `src/private.rs:179,633-636`) |

Not in the default kex list: `sntrup761x25519-sha512` (non-default `kex-sntrup` feature) and `mlkem768nistp256-sha256` / `mlkem1024nistp384-sha384` (RFC 10042; default feature `kex-mlkem-nistp`, but only in `Preferred::POST_QUANTUM`, which offers the PQ hybrids alone).

**What the Rust pass records.** `Config::default()` / `Preferred::default()` with no kex list in the statement is the default (family `unknown`, the algorithm text names the ML-KEM hybrid as first offer): the negotiated kex is the first one the peer also supports, so a peer without ML-KEM gets curve25519 and the code cannot show which. A kex name in the statement (`Preferred { kex: Cow::Borrowed(&[kex::CURVE25519, ..]), ..Preferred::default() }`) is read; with several names, the first constant in this model's order wins (PQ hybrids, then curve25519, ECDH, fixed DH groups), not the first in the list. Key generations name their algorithm (`PrivateKey::random(&mut rng, Algorithm::Ed25519)`, `Algorithm::Ecdsa { curve: EcdsaCurve::NistP384 }`, 0.45's `KeyPair::generate_ed25519()` / `generate_rsa(3072, ..)`); a loaded key (`load_secret_key`, `decode_secret_key`) carries its own.

**Post-quantum families.**
- `mlkem768x25519-sha256`, `mlkem768nistp256-sha256`, `mlkem1024nistp384-sha384`: family `ML-KEM`, `parameters` naming both parts. A hybrid holds if either part holds, the same choice the openssl model makes for `X25519MLKEM768`.
- `ssh-mldsa44-ed25519`, `ssh-mldsa87-p384` (composite signatures, both must verify): family `ML-DSA`, `parameters` naming both parts. `key_bits` is null (as for every ML-DSA asset in these models), so these records stay `needs_validation`.
- `sntrup761x25519-sha512`: family `NTRU-Prime`. Streamlined NTRU Prime is a post-quantum KEM (OpenSSH's default key exchange since 9.0) but not a NIST standard; `crypto-inventory-1` counts `NTRU-Prime` as post-quantum, so this hybrid is reported `post_quantum`.

A bare `decode_secret_key(..)` after `use russh::keys::decode_secret_key` is reached (fixture `bare.rs`), and `use russh::keys::*` binds the names in this model's `exports`. Still not reached: session methods (`authenticate_publickey`, `best_supported_rsa_hash`) and russh-keys 0.45's `sign_detached` / `verify_detached` (not in the method table). `Config::default()` is reported as operation `tls-config` (the pass names a `Config` type's calls that way).

Versions: 0.65 is the most downloaded russh line (crates.io all-time 0.65 2.1M, 0.62 1.5M); its default kex list is the same, without sntrup, the nistp hybrids or ML-DSA host keys. russh-keys is most used at 0.45 (1.1M) and 0.38 (0.9M): those have `key::KeyPair` (`generate_ed25519`, `generate_rsa(bits, SignatureHash)`); 0.46+ re-export ssh-key's `PrivateKey` / `Algorithm`, as `russh::keys` does now. The 0.45 shapes were checked against russh-keys 0.45.0; 0.38 was not read.

Verified against russh 0.66.1 (`Cargo.toml` features, `src/lib_inner.rs`, `src/negotiation.rs`, `src/kex/mod.rs`, `src/keys/mod.rs`, `src/keys/format/mod.rs`, `src/keys/key.rs`, `src/client/mod.rs`, `examples/*.rs`), russh 0.65.4 (`src/negotiation.rs`, `src/kex/mod.rs`, `Cargo.toml`), ssh-key 0.7.0-rc.13 (`src/algorithm.rs`, `src/private.rs`, `Cargo.toml`), russh-keys 0.49.2 (`src/lib.rs`, `src/key.rs`) and russh-keys 0.45.0 (`src/key.rs`, `src/lib.rs`). The record is `docs/security-models/verification/crypto-tier2-crates.json`.

**Public-key import/export and pinning.** Warpgate locks russh 0.65.4 and ssh-key 0.7.0-rc.12; the published archives matched both Cargo.lock SHA-256 checksums. `russh/src/keys/mod.rs` (also checked in 0.66.1) re-exports `PublicKey`, `PrivateKey` and the `ssh_key` module. `ssh-key/src/public.rs` decodes with `from_openssh`/`from_bytes` and exports with `encode_openssh`, `to_openssh`, `to_bytes` and the OpenSSH writer APIs. `russh::keys::PublicKeyBase64` exports a binary public-key blob or its base64 representation; on a `PrivateKey` both methods delegate to the public half. Export does not sign, choose an algorithm, or validate trust. `russh/src/keys/known_hosts.rs` compares a presented key against the pinned key; the built-in helpers do not verify a cryptographic signature. The same distinction applies when an application compares exported keys itself.

`PrivateKey::key_data` and `PublicKey::key_data` expose the typed `ssh-key` data enums re-exported by `russh`. Their `is_rsa()` checks the enum variant; it is SSH metadata inspection, not evidence of an RSA key, a chosen hash, or a signature operation.

The Rust pass matches these exports only when it resolves the receiver's key type. It can match a typed parameter or local, but may miss a local inferred from a fallible import chain (`PublicKey::from_openssh(..)?`) with no type annotation.
