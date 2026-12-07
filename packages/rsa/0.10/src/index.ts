import type { Asset, AssetTable, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const RSA: Asset = { "family": "RSA", "algorithm": "RSA", "key_bits": null };
const PKCS1_SIGN: Asset = { "family": "RSA", "algorithm": "RSASSA-PKCS1-v1_5", "key_bits": null, "function": "signature" };
const PSS: Asset = { "family": "RSA", "algorithm": "RSASSA-PSS", "key_bits": null, "function": "signature" };
const OAEP: Asset = { "family": "RSA", "algorithm": "RSAES-OAEP", "key_bits": null, "function": "public_key_encryption" };
const PKCS1_ENCRYPT: Asset = { "family": "RSA", "algorithm": "RSAES-PKCS1-v1_5", "key_bits": null, "function": "public_key_encryption" };

/** The padding-scheme values a `sign` / `verify` / `encrypt` / `decrypt` call takes (`Pkcs1v15Sign::new::<Sha256>()`, `Pss::new::<Sha256>()`, `Oaep::new::<Sha256>()`, `Pkcs1v15Encrypt`). */
const SCHEMES: AssetTable = {
  "Pkcs1v15Sign": PKCS1_SIGN,
  "Pss": PSS,
  "Oaep": OAEP,
  "Pkcs1v15Encrypt": PKCS1_ENCRYPT
};

/**
 * The crate's crypto facts for the Rust pass. Every path of the crate is RSA. The constants, tried in order on the
 * call's path and statement, name the modulus where a literal size sits next to a key generation
 * (`RsaPrivateKey::new(&mut rng, 2048)`, `pkcs1v15::SigningKey::<Sha256>::random(&mut rng, 3072)`), the 0.10
 * default (`Generate`: 3072 bits), and the padding scheme where the statement names one. The last constant is RSA
 * with no size: the key decides.
 */
const RUST: RustCrate = {
  "crate": "rsa",
  "kind": "multi",
  "note": "rsa (RustCrypto): RSA only; the padding scheme (PKCS#1 v1.5, PSS, OAEP) is named by the call or the key wrapper, the modulus by the key generation (a literal bit size, or 3072 by the 0.10 Generate default)",
  "notPublicKey": "(^|::)(sha2|rand_core|BigUint|BoxedUint|errors|Error|CrtValue|PublicKeyParts|PrivateKeyParts|SignatureEncoding)(::|$)",
  "constants": [
    { "pattern": "pkcs1v15::SigningKey[^;]*::random\\w*\\([^,]*,\\s*1024\\b", "asset": { ...PKCS1_SIGN, "key_bits": 1024 }, "note": "SigningKey::random(rng, bit_size) (pkcs1v15/signing_key.rs:62)" },
    { "pattern": "pkcs1v15::SigningKey[^;]*::random\\w*\\([^,]*,\\s*2048\\b", "asset": { ...PKCS1_SIGN, "key_bits": 2048 } },
    { "pattern": "pkcs1v15::SigningKey[^;]*::random\\w*\\([^,]*,\\s*3072\\b", "asset": { ...PKCS1_SIGN, "key_bits": 3072 } },
    { "pattern": "pkcs1v15::SigningKey[^;]*::random\\w*\\([^,]*,\\s*4096\\b", "asset": { ...PKCS1_SIGN, "key_bits": 4096 } },
    { "pattern": "pss::(Blinded)?SigningKey[^;]*::random\\w*\\([^,]*,\\s*1024\\b", "asset": { ...PSS, "key_bits": 1024 }, "note": "SigningKey::random(rng, bit_size) (pss/signing_key.rs:75)" },
    { "pattern": "pss::(Blinded)?SigningKey[^;]*::random\\w*\\([^,]*,\\s*2048\\b", "asset": { ...PSS, "key_bits": 2048 } },
    { "pattern": "pss::(Blinded)?SigningKey[^;]*::random\\w*\\([^,]*,\\s*3072\\b", "asset": { ...PSS, "key_bits": 3072 } },
    { "pattern": "pss::(Blinded)?SigningKey[^;]*::random\\w*\\([^,]*,\\s*4096\\b", "asset": { ...PSS, "key_bits": 4096 } },
    { "pattern": "PrivateKey::new(_with_exp)?\\([^,]*,\\s*1024\\b", "asset": { ...RSA, "key_bits": 1024 }, "note": "new(rng, bit_size); 1024 is the 0.10 minimum (public_key.rs:36)" },
    { "pattern": "PrivateKey::new(_with_exp)?\\([^,]*,\\s*2048\\b", "asset": { ...RSA, "key_bits": 2048 } },
    { "pattern": "PrivateKey::new(_with_exp)?\\([^,]*,\\s*3072\\b", "asset": { ...RSA, "key_bits": 3072 } },
    { "pattern": "PrivateKey::new(_with_exp)?\\([^,]*,\\s*4096\\b", "asset": { ...RSA, "key_bits": 4096 } },
    { "pattern": "pkcs1v15::SigningKey[^;]*::(try_)?generate(_from_rng)?\\(", "asset": { ...PKCS1_SIGN, "key_bits": 3072 }, "note": "the 0.10 default: Generate makes a PrivateKey::DEFAULT_BITS = 3072-bit key, e = 65537 (private_key.rs:148,618-639; pkcs1v15/signing_key.rs:106-114)" },
    { "pattern": "pss::SigningKey[^;]*::(try_)?generate(_from_rng)?\\(", "asset": { ...PSS, "key_bits": 3072 }, "note": "the 0.10 default: Generate makes a PrivateKey::DEFAULT_BITS = 3072-bit key (private_key.rs:148; pss/signing_key.rs:103-111)" },
    { "pattern": "PrivateKey::(try_)?generate(_from_rng)?\\(", "asset": { ...RSA, "key_bits": 3072 }, "note": "the 0.10 default: Generate makes a PrivateKey::DEFAULT_BITS = 3072-bit key, e = 65537 (private_key.rs:148,618-639)" },
    { "pattern": "Pkcs1v15Sign|(^|::)pkcs1v15::(SigningKey|VerifyingKey|Signature)\\b", "asset": PKCS1_SIGN, "note": "RSASSA-PKCS1-v1_5; the modulus is the key's" },
    { "pattern": "\\bPss::|(^|::)pss::|BlindedSigningKey", "asset": PSS, "note": "RSASSA-PSS; the modulus is the key's" },
    { "pattern": "\\bOaep::|(^|::)oaep::", "asset": OAEP, "note": "RSAES-OAEP; the modulus is the key's" },
    { "pattern": "Pkcs1v15Encrypt|(^|::)pkcs1v15::(EncryptingKey|DecryptingKey)\\b", "asset": PKCS1_ENCRYPT, "note": "RSAES-PKCS1-v1_5 (deprecated by the crate: Marvin attack, pkcs1v15.rs:1-22); the modulus is the key's" },
    { "pattern": ".", "asset": RSA, "note": "RSA: the modulus is the key's, or a bit size in code that is not a literal 1024/2048/3072/4096 next to the call" }
  ],
  "traits": ["Signer", "Verifier", "RandomizedSigner", "DigestSigner", "DigestVerifier", "RandomizedDigestSigner", "PrehashSigner", "PrehashVerifier"]
};

/** The crate's calls, by Rust path (`Type::fn`, `Type().method` for a method of a value). Documentation of the API the Rust pass reaches through `rust`; it does not read this list. */
const CRYPTO: CryptoOp[] = [
  { "api": "RsaPrivateKey::new", "operation": "keygen", "algorithm": [{ "fixed": RSA }], "keySize": 1, "note": "new(rng, bit_size), e = 65537 (0.9 key.rs:217; 0.10 private_key.rs:158). 0.10 rejects bit_size < 1024" },
  { "api": "RsaPrivateKey::new_with_exp", "operation": "keygen", "algorithm": [{ "fixed": RSA }], "keySize": 1 },
  { "api": "PrivateKey::new", "operation": "keygen", "algorithm": [{ "fixed": RSA }], "keySize": 1, "note": "0.10 name; RsaPrivateKey is a deprecated alias (lib.rs:294-300)" },
  { "api": "PrivateKey::generate", "operation": "keygen", "algorithm": [{ "fixed": { ...RSA, "key_bits": 3072 } }], "note": "0.10 `Generate` trait: DEFAULT_BITS = 3072, e = 65537 (private_key.rs:148,618-639); also generate_from_rng, try_generate, try_generate_from_rng" },
  { "api": "RsaPrivateKey::from_pkcs1_pem", "operation": "key-import", "algorithm": [{ "fixed": RSA }], "key": 0, "note": "pkcs1::DecodeRsaPrivateKey; likewise from_pkcs1_der" },
  { "api": "RsaPrivateKey::from_pkcs8_pem", "operation": "key-import", "algorithm": [{ "fixed": RSA }], "key": 0, "note": "pkcs8::DecodePrivateKey; likewise from_pkcs8_der" },
  { "api": "RsaPublicKey::from_pkcs1_pem", "operation": "key-import", "algorithm": [{ "fixed": RSA }], "key": 0, "note": "pkcs1::DecodeRsaPublicKey; likewise from_pkcs1_der" },
  { "api": "RsaPublicKey::from_public_key_pem", "operation": "key-import", "algorithm": [{ "fixed": RSA }], "key": 0, "note": "pkcs8::DecodePublicKey; likewise from_public_key_der" },
  { "api": "RsaPublicKey::new", "operation": "key-import", "algorithm": [{ "fixed": RSA }], "note": "from (n, e); 0.9 caps n at 4096 bits (key.rs:174), 0.10 accepts 1024..=8192 (public_key.rs:36-39)" },
  { "api": "RsaPrivateKey().to_public_key", "operation": "key-export", "algorithm": [{ "fixed": RSA }] },
  { "api": "RsaPrivateKey().sign", "operation": "sign", "function": "signature", "algorithm": [{ "from": 0, "names": SCHEMES }], "payload": 1, "note": "sign(padding, digest): Pkcs1v15Sign or Pss" },
  { "api": "RsaPrivateKey().sign_with_rng", "operation": "sign", "function": "signature", "algorithm": [{ "from": 1, "names": SCHEMES }], "payload": 2 },
  { "api": "RsaPublicKey().verify", "operation": "verify", "function": "signature", "algorithm": [{ "from": 0, "names": SCHEMES }], "payload": 1 },
  { "api": "RsaPublicKey().encrypt", "operation": "encrypt", "function": "public_key_encryption", "algorithm": [{ "from": 1, "names": SCHEMES }], "payload": 2, "note": "encrypt(rng, padding, msg): Oaep or Pkcs1v15Encrypt" },
  { "api": "RsaPrivateKey().decrypt", "operation": "decrypt", "function": "public_key_encryption", "algorithm": [{ "from": 0, "names": SCHEMES }] },
  { "api": "RsaPrivateKey().decrypt_blinded", "operation": "decrypt", "function": "public_key_encryption", "algorithm": [{ "from": 1, "names": SCHEMES }] },
  { "api": "Pkcs1v15Sign::new", "operation": "other", "function": "signature", "algorithm": [{ "fixed": PKCS1_SIGN }], "note": "the padding value; new::<D>() with a digest OID prefix, new_unprefixed() without (0.9 pkcs1v15.rs:74-98)" },
  { "api": "Pss::new", "operation": "other", "function": "signature", "algorithm": [{ "fixed": PSS }], "note": "also new_with_salt, new_blinded, new_blinded_with_salt" },
  { "api": "Oaep::new", "operation": "other", "function": "public_key_encryption", "algorithm": [{ "fixed": OAEP }], "note": "also new_with_label, new_with_mgf_hash, new_with_mgf_hash_and_label" },
  { "api": "pkcs1v15::SigningKey::new", "operation": "other", "function": "signature", "algorithm": [{ "fixed": PKCS1_SIGN }], "key": 0 },
  { "api": "pkcs1v15::SigningKey::random", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": PKCS1_SIGN }], "keySize": 1 },
  { "api": "pkcs1v15::SigningKey().sign", "operation": "sign", "function": "signature", "algorithm": [{ "fixed": PKCS1_SIGN }], "payload": 0, "note": "signature::Signer; also sign_with_rng (RandomizedSigner), sign_digest" },
  { "api": "pkcs1v15::VerifyingKey::new", "operation": "other", "function": "signature", "algorithm": [{ "fixed": PKCS1_SIGN }], "key": 0 },
  { "api": "pkcs1v15::VerifyingKey().verify", "operation": "verify", "function": "signature", "algorithm": [{ "fixed": PKCS1_SIGN }], "payload": 0 },
  { "api": "pss::SigningKey::new", "operation": "other", "function": "signature", "algorithm": [{ "fixed": PSS }], "key": 0 },
  { "api": "pss::SigningKey::random", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": PSS }], "keySize": 1 },
  { "api": "pss::SigningKey().sign_with_rng", "operation": "sign", "function": "signature", "algorithm": [{ "fixed": PSS }], "payload": 1 },
  { "api": "pss::BlindedSigningKey::new", "operation": "other", "function": "signature", "algorithm": [{ "fixed": PSS }], "key": 0, "note": "deprecated in 0.10: pss::SigningKey blinds by default" },
  { "api": "pss::BlindedSigningKey::random", "operation": "keygen", "function": "signature", "algorithm": [{ "fixed": PSS }], "keySize": 1 },
  { "api": "pss::VerifyingKey::new", "operation": "other", "function": "signature", "algorithm": [{ "fixed": PSS }], "key": 0 },
  { "api": "pss::VerifyingKey().verify", "operation": "verify", "function": "signature", "algorithm": [{ "fixed": PSS }], "payload": 0 },
  { "api": "oaep::EncryptingKey::new", "operation": "other", "function": "public_key_encryption", "algorithm": [{ "fixed": OAEP }], "key": 0 },
  { "api": "oaep::DecryptingKey::new", "operation": "other", "function": "public_key_encryption", "algorithm": [{ "fixed": OAEP }], "key": 0 },
  { "api": "pkcs1v15::EncryptingKey::new", "operation": "other", "function": "public_key_encryption", "algorithm": [{ "fixed": PKCS1_ENCRYPT }], "key": 0 },
  { "api": "pkcs1v15::DecryptingKey::new", "operation": "other", "function": "public_key_encryption", "algorithm": [{ "fixed": PKCS1_ENCRYPT }], "key": 0 },
  { "api": "PublicKey().oaep_encrypt", "operation": "encrypt", "function": "public_key_encryption", "algorithm": [{ "fixed": OAEP }], "payload": 0, "note": "0.10 inherent method (oaep.rs:38); also oaep_encrypt_with_rng. Not reached by the Rust pass (not a METHOD_OP name)" },
  { "api": "PrivateKey().oaep_decrypt", "operation": "decrypt", "function": "public_key_encryption", "algorithm": [{ "fixed": OAEP }], "note": "0.10 (oaep.rs:74). Not reached by the Rust pass" },
  { "api": "PublicKey().pkcs1v15_encrypt", "operation": "encrypt", "function": "public_key_encryption", "algorithm": [{ "fixed": PKCS1_ENCRYPT }], "payload": 0, "note": "0.10, `pkcs1v15` feature (pkcs1v15.rs:67). Not reached by the Rust pass" },
  { "api": "PrivateKey().pkcs1v15_decrypt", "operation": "decrypt", "function": "public_key_encryption", "algorithm": [{ "fixed": PKCS1_ENCRYPT }], "note": "0.10, `pkcs1v15` feature (pkcs1v15.rs:129). Not reached by the Rust pass" },
  { "api": "PrivateKey().pkcs1v15_sign", "operation": "sign", "function": "signature", "algorithm": [{ "fixed": PKCS1_SIGN }], "payload": 0, "note": "0.10, `pkcs1v15` feature (pkcs1v15.rs:162). Not reached by the Rust pass" },
  { "api": "PublicKey().pkcs1v15_verify", "operation": "verify", "function": "signature", "algorithm": [{ "fixed": PKCS1_SIGN }], "payload": 0, "note": "0.10 (pkcs1v15.rs:89). Not reached by the Rust pass" },
  { "api": "PrivateKey().pss_sign", "operation": "sign", "function": "signature", "algorithm": [{ "fixed": PSS }], "payload": 0, "note": "0.10 (pss.rs:77). Not reached by the Rust pass" },
  { "api": "PublicKey().pss_verify", "operation": "verify", "function": "signature", "algorithm": [{ "fixed": PSS }], "payload": 0, "note": "0.10 (pss.rs:43). Not reached by the Rust pass" }
];

/**
 * rsa (RustCrypto): RSA key generation, PKCS#1 v1.5 / PSS signatures and PKCS#1 v1.5 / OAEP encryption. Every call is
 * RSA; a literal bit size next to the key generation, or the 0.10 `Generate` default (3072), names the modulus.
 *
 * ```ts
 * const crates = [...rsa().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function rsa() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "rsa", ecosystem: "crates", modules: ["rsa"], modeledFor: "0.9.x, 0.10.x" }, rust: RUST, crypto: CRYPTO }],
  };
}

export default rsa;
