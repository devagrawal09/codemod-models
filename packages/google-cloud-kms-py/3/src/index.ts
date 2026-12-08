import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

// CryptoKeyVersion.CryptoKeyVersionAlgorithm in kms_v1/types/resources.py (3.19.0).
// Proto-plus accepts enum names and integers. The audit also sees EnumClass.MEMBER as MEMBER.
const rsa = (algorithm: string, key_bits: number, fn: Asset["function"] = "signature"): Asset => ({ family: "RSA", algorithm, key_bits, function: fn });
const ec = (algorithm: string, key_bits: number, parameters: string, family = "ECDSA"): Asset => ({ family, algorithm, parameters, key_bits, function: "signature" });
const pq = (family: string, algorithm: string, fn: Asset["function"] = "signature"): Asset => ({ family, algorithm, parameters: algorithm, key_bits: null, function: fn });
const symmetric = "symmetric" as const;
type Entry = [number, string, Asset | "symmetric"];
const entries: Entry[] = [
  [1, "GOOGLE_SYMMETRIC_ENCRYPTION", symmetric],
  [41, "AES_128_GCM", symmetric], [19, "AES_256_GCM", symmetric],
  [42, "AES_128_CBC", symmetric], [43, "AES_256_CBC", symmetric],
  [44, "AES_128_CTR", symmetric], [45, "AES_256_CTR", symmetric],
  [18, "EXTERNAL_SYMMETRIC_ENCRYPTION", symmetric], [73, "AES_256_KWP", symmetric],
  [32, "HMAC_SHA256", symmetric], [33, "HMAC_SHA1", symmetric], [34, "HMAC_SHA384", symmetric],
  [35, "HMAC_SHA512", symmetric], [36, "HMAC_SHA224", symmetric],
  ...([2048, 3072, 4096] as const).flatMap((size, i): Entry[] => [
    [2 + i, `RSA_SIGN_PSS_${size}_SHA256`, rsa("RSASSA-PSS with SHA-256", size)],
    [5 + i, `RSA_SIGN_PKCS1_${size}_SHA256`, rsa("RSASSA-PKCS1-v1_5 with SHA-256", size)],
    [28 + i, `RSA_SIGN_RAW_PKCS1_${size}`, rsa("RSASSA-PKCS1-v1_5 without a digest prefix", size)],
    [8 + i, `RSA_DECRYPT_OAEP_${size}_SHA256`, rsa("RSA-OAEP with SHA-256", size, "public_key_encryption")],
    [37 + i, `RSA_DECRYPT_OAEP_${size}_SHA1`, rsa("RSA-OAEP with SHA-1", size, "public_key_encryption")],
  ]),
  [15, "RSA_SIGN_PSS_4096_SHA512", rsa("RSASSA-PSS with SHA-512", 4096)],
  [16, "RSA_SIGN_PKCS1_4096_SHA512", rsa("RSASSA-PKCS1-v1_5 with SHA-512", 4096)],
  [17, "RSA_DECRYPT_OAEP_4096_SHA512", rsa("RSA-OAEP with SHA-512", 4096, "public_key_encryption")],
  [12, "EC_SIGN_P256_SHA256", ec("ECDSA P-256 with SHA-256", 256, "P-256")],
  [13, "EC_SIGN_P384_SHA384", ec("ECDSA P-384 with SHA-384", 384, "P-384")],
  [31, "EC_SIGN_SECP256K1_SHA256", ec("ECDSA secp256k1 with SHA-256", 256, "secp256k1")],
  [40, "EC_SIGN_ED25519", ec("Ed25519", 256, "Ed25519", "EdDSA")],
  [47, "ML_KEM_768", pq("ML-KEM", "ML-KEM-768", "key_exchange")],
  [48, "ML_KEM_1024", pq("ML-KEM", "ML-KEM-1024", "key_exchange")],
  [63, "KEM_XWING", pq("hybrid", "X-Wing (ML-KEM-768 + X25519)", "key_exchange")],
  ...([[44, 68, 70], [65, 56, 67], [87, 69, 71]] as const).flatMap(([set, pure, ext]): Entry[] => [
    [pure, `PQ_SIGN_ML_DSA_${set}`, pq("ML-DSA", `ML-DSA-${set}`)],
    [ext, `PQ_SIGN_ML_DSA_${set}_EXTERNAL_MU`, pq("ML-DSA", `ML-DSA-${set} external mu`)],
  ]),
  [57, "PQ_SIGN_SLH_DSA_SHA2_128S", pq("SLH-DSA", "SLH-DSA-SHA2-128s")],
  [60, "PQ_SIGN_HASH_SLH_DSA_SHA2_128S_SHA256", pq("SLH-DSA", "HashSLH-DSA-SHA2-128s with SHA-256")],
];

export const KEY_ALGORITHMS: AssetTable = Object.fromEntries(entries.flatMap(([number, name, asset]) =>
  [[number, asset], [name, asset]]));
const controls: Arg[] = [
  { arg: 0, option: ["request", "crypto_key", "version_template", "algorithm"] },
  { arg: -1, option: ["crypto_key", "version_template", "algorithm"] },
];
const clients = ["cloud.kms", "cloud.kms_v1"].flatMap((prefix) =>
  ["KeyManagementServiceClient", "KeyManagementServiceAsyncClient"].map((name) => `${prefix}.${name}`));
const records = ["cloud.kms", "cloud.kms_v1"].flatMap((prefix) =>
  ["CreateCryptoKeyRequest", "CryptoKey", "CryptoKeyVersionTemplate"].map((name) => `${prefix}.${name}`));
const protocol = "KMS (Google Cloud KMS)";
const managed = "Google Cloud KMS";
const key = { arg: -1, option: "name" };
const remoteKey = "The key version name does not identify the algorithm (KMS chooses it from the remote key)";
const security: LibrarySecurity = {
  library: { name: "google-cloud-kms", ecosystem: "pypi", modules: ["google.cloud.kms_v1", "google.cloud.kms"], modeledFor: "3.19.x" },
  types: Object.fromEntries(clients.map((path) => [`${path}()`, [path.split(".").at(-1)!]])),
  recordTypes: records,
  crypto: clients.flatMap((path): CryptoOp[] => [
    { api: `${path}().create_crypto_key`, operation: "keygen", protocol, managed, algorithm: controls.map((from) => ({ from, names: KEY_ALGORITHMS })) },
    { api: `${path}().get_public_key`, operation: "key-export", protocol, managed, key, note: remoteKey },
    { api: `${path}().asymmetric_sign`, operation: "sign", protocol, managed, key, note: remoteKey },
    { api: `${path}().asymmetric_decrypt`, operation: "decrypt", protocol, managed, key, note: remoteKey },
    { api: `${path}().decapsulate`, operation: "kem", function: "key_exchange", protocol, managed, key, note: remoteKey },
  ]),
  inert: [...records, ...clients.flatMap((path) => [
    path,
    ...["encrypt", "decrypt", "raw_encrypt", "raw_decrypt", "mac_sign", "mac_verify", "create_key_ring", "create_crypto_key_version"]
      .map((name) => `${path}().${name}`),
  ])],
};

export const googleCloudKmsPy = () => ({ security: (): LibrarySecurity[] => [security] });
export default googleCloudKmsPy;
