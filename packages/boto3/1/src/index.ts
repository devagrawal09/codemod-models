import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const kw = (option: string): Arg => ({ arg: -1, option });
const asset = (family: string, algorithm: string, key_bits: number | null = null, parameters?: string, fn?: Asset["function"]): Asset =>
  ({ family, algorithm, key_bits, parameters, function: fn });
const pq = (family: "ML-DSA" | "ML-KEM", parameter: number): Asset => {
  const name = `${family}-${parameter}`;
  return asset(family, name, null, name, family === "ML-DSA" ? "signature" : "key_exchange");
};

// botocore 1.44.20, KMS service model: KeySpec, SigningAlgorithmSpec,
// EncryptionAlgorithmSpec and EncapsulationAlgorithmSpec.
export const KEY_SPECS: AssetTable = {
  RSA_2048: asset("RSA", "RSA", 2048),
  RSA_3072: asset("RSA", "RSA", 3072),
  RSA_4096: asset("RSA", "RSA", 4096),
  ECC_NIST_P256: asset("ECC", "ECC P-256", 256, "P-256"),
  ECC_NIST_P384: asset("ECC", "ECC P-384", 384, "P-384"),
  ECC_NIST_P521: asset("ECC", "ECC P-521", 521, "P-521"),
  ECC_SECG_P256K1: asset("ECDSA", "ECDSA secp256k1", 256, "secp256k1", "signature"),
  ECC_NIST_EDWARDS25519: asset("EdDSA", "Ed25519", 256, "Ed25519", "signature"),
  SM2: asset("SM2", "SM2", 256),
  ML_DSA_44: pq("ML-DSA", 44),
  ML_DSA_65: pq("ML-DSA", 65),
  ML_DSA_87: pq("ML-DSA", 87),
  ML_KEM_512: pq("ML-KEM", 512),
  ML_KEM_768: pq("ML-KEM", 768),
  ML_KEM_1024: pq("ML-KEM", 1024),
  SYMMETRIC_DEFAULT: "symmetric", HMAC_224: "symmetric", HMAC_256: "symmetric", HMAC_384: "symmetric", HMAC_512: "symmetric",
};
const LEGACY_SPECS = Object.fromEntries(Object.entries(KEY_SPECS).filter(([name]) => !/^(ML_|ECC_NIST_EDWARDS)/.test(name)));
const SIGNING: AssetTable = {
  ...Object.fromEntries([256, 384, 512].flatMap((sha) => [
    [`RSASSA_PSS_SHA_${sha}`, asset("RSA", `RSASSA-PSS with SHA-${sha}`)],
    [`RSASSA_PKCS1_V1_5_SHA_${sha}`, asset("RSA", `RSASSA-PKCS1-v1_5 with SHA-${sha}`)],
    [`ECDSA_SHA_${sha}`, asset("ECDSA", `ECDSA with SHA-${sha}`)],
  ])),
  SM2DSA: asset("SM2", "SM2DSA"),
  ML_DSA_SHAKE_256: asset("ML-DSA", "ML-DSA with SHAKE-256"),
  ED25519_SHA_512: asset("EdDSA", "Ed25519", 256, "Ed25519"),
  ED25519_PH_SHA_512: asset("EdDSA", "Ed25519ph", 256, "Ed25519"),
};
const ENCRYPTION: AssetTable = {
  SYMMETRIC_DEFAULT: "symmetric",
  RSAES_OAEP_SHA_1: asset("RSA", "RSAES-OAEP with SHA-1"),
  RSAES_OAEP_SHA_256: asset("RSA", "RSAES-OAEP with SHA-256"),
  SM2PKE: asset("SM2", "SM2PKE"),
};
const KEM: AssetTable = { ML_KEM: asset("ML-KEM", "ML-KEM", null, undefined, "key_exchange") };
const protocol = "KMS (AWS KMS)";
const managed = "AWS KMS";
const methods = (methods: Array<[string, CryptoOp["operation"]]>, algorithm: CryptoOp["algorithm"], key?: string): CryptoOp[] =>
  methods.map(([method, operation]) => ({ api: `KmsClient().${method}`, operation, protocol, managed, algorithm,
    ...(operation === "keygen" ? { function: "other" as const } : {}), ...(key ? { key: kw(key) } : {}) }));
const factory = ["client", "Session().client", "session.Session().client"];
const security: LibrarySecurity = {
  library: { name: "boto3", ecosystem: "pypi", modules: ["boto3"], modeledFor: "1.44.x" },
  // Synthetic result shape: botocore creates service client classes at runtime.
  results: Object.fromEntries(factory.map((api) => [api, "KmsClient()"])),
  resultWhen: Object.fromEntries(factory.map((api) => [api, { arg: { arg: 0, option: "service_name" }, equals: "kms" }])),
  crypto: [
    ...methods([["create_key", "keygen"]], [
      { from: kw("KeySpec"), names: KEY_SPECS },
      { from: kw("CustomerMasterKeySpec"), names: LEGACY_SPECS },
      { absent: [kw("KeySpec"), kw("CustomerMasterKeySpec")], default: "symmetric", note: "CreateKey defaults to SYMMETRIC_DEFAULT" },
    ]),
    ...methods([["sign", "sign"], ["verify", "verify"]], [{ from: kw("SigningAlgorithm"), names: SIGNING }], "KeyId"),
    ...methods([["encrypt", "encrypt"], ["decrypt", "decrypt"]], [
      { from: kw("EncryptionAlgorithm"), names: ENCRYPTION },
      { absent: [kw("EncryptionAlgorithm")], default: "symmetric", note: "Encrypt/Decrypt defaults to SYMMETRIC_DEFAULT" },
    ], "KeyId"),
    ...methods([["encapsulate", "kem"], ["decapsulate", "kem"]], [{ from: kw("EncapsulationAlgorithm"), names: KEM }], "KeyId"),
    { api: "KmsClient().get_public_key", operation: "key-export", protocol, managed, key: kw("KeyId"), note: "The KMS key ID does not identify its algorithm" },
  ],
  inert: [
    "Session", "session.Session", ...factory, "resource", "Session().resource", "session.Session().resource",
    "client().*", "Session().client().*", "session.Session().client().*",
    "KmsClient().generate_mac", "KmsClient().verify_mac", "KmsClient().generate_data_key", "KmsClient().generate_data_key_without_plaintext",
  ],
};

export const boto3 = () => ({ security: (): LibrarySecurity[] => [security] });
export default boto3;
