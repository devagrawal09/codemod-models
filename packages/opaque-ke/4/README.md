# @codemod-models/opaque-ke-4

opaque-ke: the OPAQUE augmented PAKE (RFC 9807). The application's `CipherSuite` type decides the OPRF group, the key exchange and the KSF; an ML-KEM hybrid (`TripleDhKem`) exists only in the 4.1 / 5.0 pre-releases.

```ts
import { opaqueKe } from "@codemod-models/opaque-ke-4";
const crates = opaqueKe().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`opaque_ke`), its kind (`multi`), the group and KEM types as constants, and the parameter builders and re-exports (`ServerLoginParameters`, `ksf`, `rand`, `argon2`, ...) that are not a public-key operation.

**What decides the algorithm.** The application declares a suite:

```rust
impl CipherSuite for Suite {
    type OprfCs = opaque_ke::Ristretto255;                               // OPRF group
    type KeyExchange = opaque_ke::TripleDh<opaque_ke::Ristretto255, sha2::Sha512>; // AKE + its group
    type Ksf = argon2::Argon2<'static>;                                  // password stretching
}
```

and then calls `ServerSetup::<Suite>::new(&mut rng)`, `ClientRegistration::<Suite>::start(..)`, `ServerLogin::start(..)`. The inventory records the `KeyExchange` selection on the resolved crate trait implementation, not as an executed handshake. It identifies `TripleDh` with a resolved `Ristretto255` or `Curve25519` group there; other choices are left unresolved. The implementation is not linked back to calls that only name the application's suite type. A group type written in the call's statement is read (`PrivateKey::<Ristretto255>::deserialize(..)` is ristretto255). There is no library default suite: the `ristretto255` feature is on by default, and the crate's own docs use `Ristretto255` + `TripleDh<Ristretto255, Sha512>` + `Identity` (`src/lib.rs:28-38`, with a warning that `Identity` is for tests only). Key-exchange groups: `Ristretto255`, `Curve25519` (key exchange only), any `elliptic_curve` group (P-256, P-384, P-521); `SigmaI<Ecdsa | PureEddsa | HashEddsa, G, H>` signs instead of the third DH (4.0.0). 3.x had `type KeGroup` on the suite; 4.0 moved it into `KeyExchange` (CHANGELOG 4.0.0).

**Post-quantum.** opaque-ke 4.0.1, the latest stable release, has no PQ option. The pre-releases 4.1.0-pre.1/.2 and 5.0.0-pre.0 add `TripleDhKem<G, H, K>` behind the `kem` feature (`src/key_exchange/tripledh_kem.rs`): the server encapsulates to a client ML-KEM key in KE2 and the KEM secret is mixed with the three DH products, so the key exchange is a hybrid (classical 3DH + ML-KEM). The constants record it as family `ML-KEM` with `parameters` naming both parts (`ML-KEM-768 + the 3DH group`), the same choice the openssl model makes for `X25519MLKEM768`: the session key holds if either part holds. The OPRF (and so the password file's resistance to offline guessing by a quantum adversary) stays classical; the note says so. Because the KEM type also sits in the suite declaration, the constant only fires when a statement names it.

**Operation labels.** `ServerLogin::start` generates the KE2 challenge and server state; it does not yet authenticate the client. `ServerLogin::finish` completes key agreement: the built-in exchanges check the client's KE3 MAC, and `SigmaI` also checks its signature. This still happens if the caller only uses success or failure and discards the returned session key.

`RegistrationResponse::deserialize` and `RegistrationUpload::deserialize` import the server's and client's static public keys, respectively. `ServerRegistration::deserialize` also imports the client's key via the upload decoder. `ServerRegistration::finish` just wraps an already-parsed upload. Neither decoding a registration request (an OPRF blinded element) nor restoring the client's OPRF blind state is a public-key import. Login request and response decoders delegate to the suite's `KE1Message` and `KE2Message` types; their built-in decoders import ephemeral keys, but the model does not assume this for a custom `KeyExchange`.

Verified against opaque-ke 4.0.1 and 4.1.0-pre.2 (`src/messages.rs`, `src/opaque.rs`, `src/keypair.rs`, `src/key_exchange/**`); the KEM is also checked against 5.0.0-pre.0. The original verification record is `docs/security-models/verification/crypto-tier2-crates.json`.
