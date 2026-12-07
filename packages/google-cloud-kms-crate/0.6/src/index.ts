import type { Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const algorithms: AssetTable = {};
const add = (variant: string, number: number, asset: Asset | "symmetric") => {
  algorithms[variant] = algorithms[String(number)] = asset;
};
const rsa = (bits: number, algorithm: string, fn: Asset["function"] = "signature"): Asset => ({
  family: "RSA", algorithm, key_bits: bits, function: fn,
});
// Rust enum names and wire discriminants from google-cloud-googleapis 0.16.0.
for (const [bits, pss, pkcs1, raw, oaep, oaepSha1] of [
  [2048, 2, 5, 28, 8, 37], [3072, 3, 6, 29, 9, 38], [4096, 4, 7, 30, 10, 39],
]) {
  add(`RsaSignPss${bits}Sha256`, pss, rsa(bits, "RSASSA-PSS with SHA-256"));
  add(`RsaSignPkcs1${bits}Sha256`, pkcs1, rsa(bits, "RSASSA-PKCS1-v1_5 with SHA-256"));
  add(`RsaSignRawPkcs1${bits}`, raw, rsa(bits, "RSASSA-PKCS1-v1_5 without a digest prefix"));
  add(`RsaDecryptOaep${bits}Sha256`, oaep, rsa(bits, "RSA-OAEP with SHA-256", "public_key_encryption"));
  add(`RsaDecryptOaep${bits}Sha1`, oaepSha1, rsa(bits, "RSA-OAEP with SHA-1", "public_key_encryption"));
}
add("RsaSignPss4096Sha512", 15, rsa(4096, "RSASSA-PSS with SHA-512"));
add("RsaSignPkcs14096Sha512", 16, rsa(4096, "RSASSA-PKCS1-v1_5 with SHA-512"));
add("RsaDecryptOaep4096Sha512", 17, rsa(4096, "RSA-OAEP with SHA-512", "public_key_encryption"));
add("EcSignP256Sha256", 12, { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature" });
add("EcSignP384Sha384", 13, { family: "ECDSA", algorithm: "ECDSA P-384 with SHA-384", parameters: "P-384", key_bits: 384, function: "signature" });
add("EcSignSecp256k1Sha256", 31, { family: "ECDSA", algorithm: "ECDSA secp256k1 with SHA-256", parameters: "secp256k1", key_bits: 256, function: "signature" });
add("EcSignEd25519", 40, { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" });
const symmetric = {
  GoogleSymmetricEncryption: 1, ExternalSymmetricEncryption: 18,
  HmacSha1: 33, HmacSha224: 36, HmacSha256: 32, HmacSha384: 34, HmacSha512: 35,
  Aes128Gcm: 41, Aes256Gcm: 19, Aes128Cbc: 42, Aes256Cbc: 43, Aes128Ctr: 44, Aes256Ctr: 45,
};
for (const [variant, number] of Object.entries(symmetric)) add(variant, number, "symmetric");

const create: CryptoOp["rustAlgorithm"] = {
  from: { arg: 0, fields: ["crypto_key", "version_template", "algorithm"] },
  enums: ["CryptoKeyVersionAlgorithm"], names: algorithms,
};
const managed = "Cloud KMS holds the key; validate the key version algorithm against service metadata";
const operations: [string, Omit<CryptoOp, "api">][] = [
  ["create_crypto_key", { operation: "keygen", rustAlgorithm: create }],
  ["create_crypto_key_version", { operation: "keygen", note: "the remote key's version template decides the algorithm" }],
  ["asymmetric_sign", { operation: "sign", function: "signature" }],
  ["get_public_key", { operation: "key-export" }],
  ["encrypt", { operation: "encrypt", scope: "symmetric" }],
  ["decrypt", { operation: "decrypt", scope: "symmetric" }],
  ["mac_sign", { operation: "sign", scope: "symmetric" }],
  ["mac_verify", { operation: "verify", scope: "symmetric" }],
];
const raw = "grpc::kms::v1::key_management_service_client::KeyManagementServiceClient";
const api = (client: string, method: string, op: Omit<CryptoOp, "api">): CryptoOp => ({
  api: `${client}().${method}`, protocol: "KMS (Google Cloud KMS)", managed, ...op,
});
const SECURITY: LibrarySecurity = {
  library: { name: "google-cloud-kms", ecosystem: "crates", modules: ["google_cloud_kms"], modeledFor: "0.6.x" },
  rust: {
    crate: "google_cloud_kms", kind: "multi", exactOps: true, note: managed,
    exports: ["client::Client", "grpc::apiv1::kms_client::KmsGrpcClient", raw],
    returns: { "client::Client::new": { type: "client::Client", fallible: true } },
  },
  crypto: [
    ...["client::Client", "grpc::apiv1::kms_client::KmsGrpcClient", raw].flatMap((client) => operations.map(([method, op]) => api(client, method, op))),
    api(raw, "asymmetric_decrypt", { operation: "decrypt", function: "public_key_encryption" }),
  ],
};

export function googleCloudKmsCrate() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default googleCloudKmsCrate;
