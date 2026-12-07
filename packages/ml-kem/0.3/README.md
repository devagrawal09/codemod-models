# @codemod-models/ml-kem-0.3

ml-kem (RustCrypto): ML-KEM (FIPS 203), post-quantum. The type `MlKem512` / `MlKem768` / `MlKem1024` is the parameter set.

```ts
import { mlKem } from "@codemod-models/ml-kem-0.3";
const crates = mlKem().security();
```

Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`ml_kem`), its kind (`multi`), and constants for the three parameter sets: the marker types `MlKem512` / `MlKem768` / `MlKem1024`, the `ml_kem_512` / `ml_kem_768` / `ml_kem_1024` modules (`ml_kem_768::DecapsulationKey`) and the `DecapsulationKey768`-style aliases (`src/lib.rs:98-262`). Any other path of the crate is ML-KEM with the parameter set unnamed. Family `ML-KEM`, post-quantum; `key_bits` is null, as for every ML-KEM / ML-DSA asset in these models, so records stay `needs_validation`. There is no library default parameter set (the README recommends none; the docs' example is `MlKem768`).

Calls:

| | 0.3 (latest) | 0.2 |
| --- | --- | --- |
| key generation | `MlKem768::generate_keypair()` (`getrandom` feature), `generate_keypair_from_rng(&mut rng)` (the `kem` 0.3 `Kem` trait) | `MlKem768::generate(&mut rng)` (`KemCore`) |
| from a seed | `DecapsulationKey::<P>::from_seed(seed)` | |
| encapsulate / decapsulate | `ek.encapsulate()`, `dk.decapsulate(&ct)` | `ek.encapsulate(&mut rng)`, `dk.decapsulate(&ct)` |

Not reached by the Rust pass: `encapsulate` / `decapsulate` / `encapsulate_with_rng` method calls (not in the pass's method table: the pass has no KEM method names; `kem` is a `CryptoOperation` the Rust pass never emits). The key generation next to them is reached and names the parameter set.

Versions: crates.io all-time 0.3 13M, 0.2 7.5M. The generation names differ (above); the parameter-set types are the same, so the constants cover both.

Verified against ml-kem 0.3.4 (`src/lib.rs`, `src/decapsulation_key.rs`, `src/encapsulation_key.rs`, `Cargo.toml` features), kem 0.3.0 (`src/lib.rs`: `Kem::generate_keypair`, `Encapsulate`, `Decapsulate`) and ml-kem 0.2.3 (`src/lib.rs`: `KemCore::generate`). The record is `docs/security-models/verification/crypto-tier2-crates.json`.
