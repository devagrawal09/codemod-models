import type { Asset, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

type Constant = NonNullable<RustCrate["constants"]>[number];

const CURVES: Record<string, { parameters: string; bits: number }> = {
  P256K1: { parameters: "secp256k1", bits: 256 },
  P256: { parameters: "P-256", bits: 256 },
  P384: { parameters: "P-384", bits: 384 },
  P521: { parameters: "P-521", bits: 521 },
};
const HASHES: Record<string, string> = { SHA1: "SHA-1", SHA224: "SHA-224", SHA256: "SHA-256", SHA384: "SHA-384", SHA512: "SHA-512", SHA3_256: "SHA3-256", SHA3_384: "SHA3-384", SHA3_512: "SHA3-512" };
/** The `ECDSA_<curve>_<hash>_{ASN1,FIXED}[_SIGNING]` constants of `signature` (signature.rs:880-1166), as curve and hash pairs. */
const ECDSA: [string, string][] = [
  ["P256K1", "SHA256"], ["P256K1", "SHA3_256"],
  ["P256", "SHA1"], ["P256", "SHA256"], ["P256", "SHA384"], ["P256", "SHA512"],
  ["P384", "SHA256"], ["P384", "SHA384"], ["P384", "SHA512"], ["P384", "SHA3_384"],
  ["P521", "SHA1"], ["P521", "SHA224"], ["P521", "SHA256"], ["P521", "SHA384"], ["P521", "SHA512"], ["P521", "SHA3_512"],
];
const ecdsa = ([curve, hash]: [string, string]): Constant => {
  const { parameters, bits } = CURVES[curve]!;
  return { pattern: `ECDSA_${curve}_${hash}_`, asset: { family: "ECDSA", algorithm: `ECDSA ${parameters} with ${HASHES[hash]}`, parameters, key_bits: bits, function: "signature" } };
};
const asset = (family: string, algorithm: string, key_bits: number | null, fn: Asset["function"], parameters?: string): Asset => ({ family, algorithm, ...(parameters ? { parameters } : {}), key_bits, function: fn });
const rsaParameters = (pattern: string, algorithm: string, min: number): Constant => ({ pattern, asset: asset("RSA", algorithm, null, "signature"), note: `the constant accepts moduli from ${min} to 8192 bits: the key decides` });
const rsaEncoding = (pattern: string, algorithm: string): Constant => ({ pattern, asset: asset("RSA", algorithm, null, "signature"), note: "a signing encoding: the key pair decides the modulus" });

/** The crate's crypto facts, verified against aws-lc-rs 1.19.0 (see the README). The first pattern that matches the call's path and statement decides. */
const RUST: RustCrate = {
  crate: "aws_lc_rs",
  kind: "multi",
  note: "aws-lc-rs: the algorithm constant passed to the call decides",
  notPublicKey: "(^|::)(digest|hmac|cmac|aead|cipher|key_wrap|rand|pbkdf2|hkdf|kdf|tls_prf|iv|constant_time|error|test|io)(::|$)",
  constants: [
    { pattern: "ML_?DSA_44", asset: asset("ML-DSA", "ML-DSA-44", null, "signature", "ML-DSA-44"), note: "post-quantum (FIPS 204). signature::ML_DSA_44[_SIGNING]; unstable::signature::{ML_DSA_44, MLDSA_44} are deprecated aliases since 1.18.0" },
    { pattern: "ML_?DSA_65", asset: asset("ML-DSA", "ML-DSA-65", null, "signature", "ML-DSA-65"), note: "post-quantum (FIPS 204)" },
    { pattern: "ML_?DSA_87", asset: asset("ML-DSA", "ML-DSA-87", null, "signature", "ML-DSA-87"), note: "post-quantum (FIPS 204)" },
    { pattern: "ML_KEM_512", asset: asset("ML-KEM", "ML-KEM-512", null, "key_exchange", "ML-KEM-512"), note: "post-quantum (FIPS 203)" },
    { pattern: "ML_KEM_768", asset: asset("ML-KEM", "ML-KEM-768", null, "key_exchange", "ML-KEM-768"), note: "post-quantum (FIPS 203)" },
    { pattern: "ML_KEM_1024", asset: asset("ML-KEM", "ML-KEM-1024", null, "key_exchange", "ML-KEM-1024"), note: "post-quantum (FIPS 203)" },
    ...ECDSA.map(ecdsa),
    { pattern: "ED25519|Ed25519", asset: asset("EdDSA", "Ed25519", 256, "signature", "Ed25519") },
    { pattern: "PrivateDecryptingKey[\\s\\S]*KeySize::Rsa2048", asset: asset("RSA", "RSA encryption key pair", 2048, "public_key_encryption"), note: "PrivateDecryptingKey::generate(KeySize::Rsa2048) (rsa/encryption.rs:66)" },
    { pattern: "PrivateDecryptingKey[\\s\\S]*KeySize::Rsa3072", asset: asset("RSA", "RSA encryption key pair", 3072, "public_key_encryption"), note: "PrivateDecryptingKey::generate(KeySize::Rsa3072) (rsa/encryption.rs:66)" },
    { pattern: "PrivateDecryptingKey[\\s\\S]*KeySize::Rsa4096", asset: asset("RSA", "RSA encryption key pair", 4096, "public_key_encryption"), note: "PrivateDecryptingKey::generate(KeySize::Rsa4096) (rsa/encryption.rs:66)" },
    { pattern: "PrivateDecryptingKey[\\s\\S]*KeySize::Rsa8192", asset: asset("RSA", "RSA encryption key pair", 8192, "public_key_encryption"), note: "PrivateDecryptingKey::generate(KeySize::Rsa8192) (rsa/encryption.rs:66)" },
    { pattern: "KeySize::Rsa2048", asset: asset("RSA", "RSA key pair", 2048, "signature"), note: "rsa::KeyPair::generate(KeySize::Rsa2048) (rsa/key.rs:43-55, 160)" },
    { pattern: "KeySize::Rsa3072", asset: asset("RSA", "RSA key pair", 3072, "signature"), note: "rsa::KeyPair::generate(KeySize::Rsa3072)" },
    { pattern: "KeySize::Rsa4096", asset: asset("RSA", "RSA key pair", 4096, "signature"), note: "rsa::KeyPair::generate(KeySize::Rsa4096)" },
    { pattern: "KeySize::Rsa8192", asset: asset("RSA", "RSA key pair", 8192, "signature"), note: "rsa::KeyPair::generate(KeySize::Rsa8192)" },
    { pattern: "OAEP_SHA1_MGF1SHA1", asset: asset("RSA", "RSA-OAEP with SHA-1", null, "public_key_encryption"), note: "rsa/encryption/oaep.rs:21: the key decides the modulus" },
    { pattern: "OAEP_SHA256_MGF1SHA256", asset: asset("RSA", "RSA-OAEP with SHA-256", null, "public_key_encryption"), note: "rsa/encryption/oaep.rs:28: the key decides the modulus" },
    { pattern: "OAEP_SHA384_MGF1SHA384", asset: asset("RSA", "RSA-OAEP with SHA-384", null, "public_key_encryption"), note: "rsa/encryption/oaep.rs:35: the key decides the modulus" },
    { pattern: "OAEP_SHA512_MGF1SHA512", asset: asset("RSA", "RSA-OAEP with SHA-512", null, "public_key_encryption"), note: "rsa/encryption/oaep.rs:42: the key decides the modulus" },
    { pattern: "Pkcs1PublicEncryptingKey|Pkcs1PrivateDecryptingKey", asset: asset("RSA", "RSAES-PKCS1-v1_5", null, "public_key_encryption"), note: "rsa/encryption/pkcs1.rs: the key decides the modulus" },
    rsaParameters("RSA_PKCS1_1024_8192_SHA1", "RSA PKCS1 with SHA-1", 1024),
    rsaParameters("RSA_PKCS1_1024_8192_SHA256", "RSA PKCS1 with SHA-256", 1024),
    rsaParameters("RSA_PKCS1_1024_8192_SHA512", "RSA PKCS1 with SHA-512", 1024),
    rsaParameters("RSA_PKCS1_2048_8192_SHA1", "RSA PKCS1 with SHA-1", 2048),
    rsaParameters("RSA_PKCS1_2048_8192_SHA256", "RSA PKCS1 with SHA-256", 2048),
    rsaParameters("RSA_PKCS1_2048_8192_SHA384", "RSA PKCS1 with SHA-384", 2048),
    rsaParameters("RSA_PKCS1_2048_8192_SHA512", "RSA PKCS1 with SHA-512", 2048),
    rsaParameters("RSA_PKCS1_3072_8192_SHA384", "RSA PKCS1 with SHA-384", 3072),
    rsaParameters("RSA_PSS_2048_8192_SHA256", "RSA PSS with SHA-256", 2048),
    rsaParameters("RSA_PSS_2048_8192_SHA384", "RSA PSS with SHA-384", 2048),
    rsaParameters("RSA_PSS_2048_8192_SHA512", "RSA PSS with SHA-512", 2048),
    rsaEncoding("RSA_PKCS1_SHA256", "RSA PKCS1 with SHA-256"),
    rsaEncoding("RSA_PSS_SHA256", "RSA PSS with SHA-256"),
    rsaEncoding("RSA_PKCS1_SHA384", "RSA PKCS1 with SHA-384"),
    rsaEncoding("RSA_PSS_SHA384", "RSA PSS with SHA-384"),
    rsaEncoding("RSA_PKCS1_SHA512", "RSA PKCS1 with SHA-512"),
    rsaEncoding("RSA_PSS_SHA512", "RSA PSS with SHA-512"),
    { pattern: "X25519", asset: asset("X25519", "X25519", 256, "key_exchange", "X25519") },
    { pattern: "ECDH_P256", asset: asset("ECDH", "ECDH P-256", 256, "key_exchange", "P-256") },
    { pattern: "ECDH_P384", asset: asset("ECDH", "ECDH P-384", 384, "key_exchange", "P-384") },
    { pattern: "ECDH_P521", asset: asset("ECDH", "ECDH P-521", 521, "key_exchange", "P-521") },
  ],
};

/**
 * aws-lc-rs: ring-compatible signatures and key agreement on AWS-LC, plus ML-KEM and ML-DSA (post-quantum). The algorithm constant at the call decides.
 *
 * ```ts
 * const crates = [...awsLcRs().security()];
 * const scan = await cryptoInventory().scanRust(root, crates, reexports);
 * ```
 */
export function awsLcRs() {
  return {
    /** The crate's security facts, for the crypto inventory's Rust pass. */
    security: (): LibrarySecurity[] => [{ library: { name: "aws-lc-rs", ecosystem: "crates", modules: ["aws_lc_rs"], modeledFor: "1.x" }, rust: RUST }],
  };
}

export default awsLcRs;
