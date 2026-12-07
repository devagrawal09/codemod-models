import type { AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const keySpecs: AssetTable = {
  SymmetricDefault: "symmetric",
  EccNistEdwards25519: { family: "EdDSA", algorithm: "Ed25519", key_bits: 256, function: "signature" },
  EccSecgP256K1: { family: "EC", algorithm: "EC secp256k1", parameters: "secp256k1", key_bits: 256 },
  Sm2: { family: "SM2", algorithm: "SM2", key_bits: 256 },
};
for (const bits of [2048, 3072, 4096]) keySpecs[`Rsa${bits}`] = { family: "RSA", algorithm: "RSA", key_bits: bits };
for (const bits of [256, 384, 521]) keySpecs[`EccNistP${bits}`] = { family: "EC", algorithm: `EC P-${bits}`, parameters: `P-${bits}`, key_bits: bits };
for (const bits of [224, 256, 384, 512]) keySpecs[`Hmac${bits}`] = "symmetric";
for (const size of [44, 65, 87]) keySpecs[`MlDsa${size}`] = { family: "ML-DSA", algorithm: `ML-DSA-${size}`, key_bits: null, function: "signature" };
for (const size of [512, 768, 1024]) keySpecs[`MlKem${size}`] = { family: "ML-KEM", algorithm: `ML-KEM-${size}`, key_bits: null, function: "key_exchange" };

const signing: AssetTable = {
  Ed25519Sha512: { family: "EdDSA", algorithm: "Ed25519", key_bits: 256, function: "signature" },
  Ed25519PhSha512: { family: "EdDSA", algorithm: "Ed25519ph", key_bits: 256, function: "signature" },
  MlDsaShake256: { family: "ML-DSA", algorithm: "ML-DSA with SHAKE256", key_bits: null, function: "signature" },
  Sm2Dsa: { family: "SM2", algorithm: "SM2DSA", key_bits: 256, function: "signature" },
};
for (const hash of [256, 384, 512]) {
  signing[`RsassaPssSha${hash}`] = { family: "RSA", algorithm: `RSASSA-PSS with SHA-${hash}`, key_bits: null, function: "signature" };
  signing[`RsassaPkcs1V15Sha${hash}`] = { family: "RSA", algorithm: `RSASSA-PKCS1-v1_5 with SHA-${hash}`, key_bits: null, function: "signature" };
  signing[`EcdsaSha${hash}`] = { family: "ECDSA", algorithm: `ECDSA with SHA-${hash}`, key_bits: null, function: "signature" };
}

const encryption: AssetTable = {
  RsaesOaepSha1: { family: "RSA", algorithm: "RSA-OAEP with SHA-1", key_bits: null, function: "public_key_encryption" },
  RsaesOaepSha256: { family: "RSA", algorithm: "RSA-OAEP with SHA-256", key_bits: null, function: "public_key_encryption" },
  Sm2Pke: { family: "SM2", algorithm: "SM2PKE", key_bits: 256, function: "public_key_encryption" },
  SymmetricDefault: "symmetric",
};

const create: CryptoOp["rustAlgorithm"] = {
  from: { setters: ["key_spec", "set_key_spec", "customer_master_key_spec", "set_customer_master_key_spec"] },
  enums: ["KeySpec", "CustomerMasterKeySpec"], names: keySpecs, defaultOnSend: "symmetric",
};
const sign: CryptoOp["rustAlgorithm"] = {
  from: { setters: ["signing_algorithm", "set_signing_algorithm"] }, enums: ["SigningAlgorithmSpec"], names: signing,
};
const encrypt: CryptoOp["rustAlgorithm"] = {
  from: { setters: ["encryption_algorithm", "set_encryption_algorithm"] }, enums: ["EncryptionAlgorithmSpec"], names: encryption, defaultOnSend: "symmetric",
};

const managed = "AWS KMS holds the key; validate the key spec and usage against KMS metadata";
const operations: [string, Omit<CryptoOp, "api">][] = [
  ["create_key", { operation: "keygen", rustAlgorithm: create }],
  ["sign", { operation: "sign", function: "signature", rustAlgorithm: sign }],
  ["verify", { operation: "verify", function: "signature", rustAlgorithm: sign }],
  ["get_public_key", { operation: "key-export", note: "the remote key determines the public key algorithm" }],
  ["encrypt", { operation: "encrypt", function: "public_key_encryption", rustAlgorithm: encrypt }],
  ["decrypt", { operation: "decrypt", function: "public_key_encryption", rustAlgorithm: encrypt }],
  ...(["encapsulate", "decapsulate"] as const).map((method): [string, Omit<CryptoOp, "api">] => [
    method, { operation: "kem", algorithm: [{ fixed: { family: "ML-KEM", algorithm: "ML-KEM", key_bits: null, function: "key_exchange" } }] },
  ]),
  ["generate_mac", { operation: "sign", scope: "symmetric" }],
  ["verify_mac", { operation: "verify", scope: "symmetric" }],
];

const SECURITY: LibrarySecurity = {
  library: { name: "aws-sdk-kms", ecosystem: "crates", modules: ["aws_sdk_kms"], modeledFor: "1.x" },
  rust: {
    crate: "aws_sdk_kms", kind: "multi", exactOps: true, note: managed,
    exports: ["Client", "client::Client", "types::KeySpec", "types::CustomerMasterKeySpec", "types::SigningAlgorithmSpec", "types::EncryptionAlgorithmSpec"],
    returns: { "Client::from_conf": { type: "Client" }, "client::Client::from_conf": { type: "client::Client" } },
  },
  crypto: ["Client", "client::Client"].flatMap((client) => operations.map(([method, op]) => ({
    api: `${client}().${method}`, protocol: "KMS (AWS KMS)", managed, ...op,
  }))),
};

export function awsSdkKms() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default awsSdkKms;
