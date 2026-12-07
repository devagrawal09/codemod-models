import type { Asset, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const MLKEM = (parameters: string | null): Asset => ({ "family": "ML-KEM", "algorithm": parameters ?? "ML-KEM", ...(parameters ? { "parameters": parameters } : {}), "key_bits": null, "function": "key_exchange" });
const MLKEM512 = MLKEM("ML-KEM-512");
const MLKEM768 = MLKEM("ML-KEM-768");
const MLKEM1024 = MLKEM("ML-KEM-1024");

/**
 * The crate's crypto facts for the Rust pass. Every path of the crate is ML-KEM (FIPS 203); the parameter set is the
 * type: `MlKem512` / `MlKem768` / `MlKem1024`, the `ml_kem_512` / `ml_kem_768` / `ml_kem_1024` modules, or the
 * `DecapsulationKey768`-style aliases, read when the call or its statement names one.
 */
const RUST: RustCrate = {
  "crate": "ml_kem",
  "kind": "multi",
  "note": "ml-kem (RustCrypto): ML-KEM (FIPS 203) only; the parameter set is the type parameter (MlKem512, MlKem768, MlKem1024)",
  "notPublicKey": "(^|::)(array|Array|ArraySize|B32|Seed|SharedKey|InvalidKey|Ciphertext|ParameterSet)(::|$)",
  // kem 0.3, Kem::generate_keypair[_from_rng]: (DecapsulationKey<Self>, EncapsulationKey<Self>).
  "tupleReturns": Object.fromEntries([512, 768, 1024].flatMap((size) =>
    ["generate_keypair", "generate_keypair_from_rng", "generate"].map((maker) =>
      [`MlKem${size}::${maker}`, ["DecapsulationKey", "EncapsulationKey"]]),
  )),
  "constants": [
    { "pattern": "MlKem512\\b|ml_kem_512\\b|(Dec|Enc)apsulationKey512\\b", "asset": MLKEM512, "note": "security category 1 (lib.rs:98-142)" },
    { "pattern": "MlKem768\\b|ml_kem_768\\b|(Dec|Enc)apsulationKey768\\b", "asset": MLKEM768, "note": "security category 3 (lib.rs:144-190)" },
    { "pattern": "MlKem1024\\b|ml_kem_1024\\b|(Dec|Enc)apsulationKey1024\\b", "asset": MLKEM1024, "note": "security category 5 (lib.rs:192-237)" },
    { "pattern": ".", "asset": MLKEM(null), "note": "ML-KEM; the parameter set is a type parameter not named next to the call" }
  ]
};

/** The crate's calls, by Rust path. Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  { "api": "MlKem768::generate_keypair", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": MLKEM768 }], "note": "kem::Kem::generate_keypair (kem 0.3.0 lib.rs:126, `getrandom` feature); likewise MlKem512 / MlKem1024" },
  { "api": "MlKem768::generate_keypair_from_rng", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": MLKEM768 }], "note": "kem::Kem (kem 0.3.0 lib.rs:116)" },
  { "api": "MlKem768::generate", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fixed": MLKEM768 }], "note": "ml-kem 0.2: KemCore::generate(&mut rng) (0.2.3 lib.rs:114-143)" },
  { "api": "DecapsulationKey::from_seed", "operation": "key-import", "function": "key_exchange", "algorithm": [{ "fromKey": true }], "note": "64-byte seed; the type parameter is the parameter set (decapsulation_key.rs:52)" },
  { "api": "DecapsulationKey::generate", "operation": "keygen", "function": "key_exchange", "algorithm": [{ "fromKey": true }], "note": "Generate trait (decapsulation_key.rs:208)" },
  { "api": "DecapsulationKey().encapsulation_key", "operation": "key-export", "function": "key_exchange", "algorithm": [{ "fromKey": true }] },
  { "api": "EncapsulationKey::new", "operation": "key-import", "function": "key_exchange", "algorithm": [{ "fromKey": true }], "note": "encapsulation_key.rs:32" },
  { "api": "EncapsulationKey().encapsulate", "operation": "kem", "function": "key_exchange", "algorithm": [{ "fromMaker": true }], "note": "kem::Encapsulate (kem 0.3.0 lib.rs:248); 0.2 takes &mut rng. The Rust pass records .encapsulate() when the receiver's type resolves" },
  { "api": "EncapsulationKey().encapsulate_with_rng", "operation": "kem", "function": "key_exchange", "algorithm": [{ "fromMaker": true }], "note": "encapsulation_key.rs:78. Not a METHOD_OP name, so the Rust pass does not record it" },
  { "api": "DecapsulationKey().decapsulate", "operation": "kem", "function": "key_exchange", "algorithm": [{ "fromMaker": true }], "note": "kem::Decapsulate (kem 0.3.0 lib.rs:180; decapsulation_key.rs:188). The Rust pass records .decapsulate() when the receiver's type resolves" }
];

/**
 * ml-kem: RustCrypto's ML-KEM (FIPS 203), post-quantum. The type (`MlKem512` / `MlKem768` / `MlKem1024`) is the
 * parameter set.
 *
 * ```ts
 * const crates = [...mlKem().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function mlKem() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "ml-kem", ecosystem: "crates", modules: ["ml_kem"], modeledFor: "0.2.x, 0.3.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default mlKem;
