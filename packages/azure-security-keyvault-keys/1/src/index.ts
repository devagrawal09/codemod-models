import type { AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const keyTypes: AssetTable = {
  Rsa: { family: "RSA", algorithm: "RSA", key_bits: null },
  RsaHsm: { family: "RSA", algorithm: "RSA", key_bits: null },
  Ec: { family: "EC", algorithm: "EC", key_bits: null },
  EcHsm: { family: "EC", algorithm: "EC", key_bits: null },
  Oct: "symmetric", OctHsm: "symmetric",
};
const curves: AssetTable = {
  P256: { family: "EC", algorithm: "EC P-256", parameters: "P-256", key_bits: 256 },
  P256K: { family: "EC", algorithm: "EC secp256k1", parameters: "secp256k1", key_bits: 256 },
  P384: { family: "EC", algorithm: "EC P-384", parameters: "P-384", key_bits: 384 },
  P521: { family: "EC", algorithm: "EC P-521", parameters: "P-521", key_bits: 521 },
};
const signing: AssetTable = {
  Es256: { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature" },
  Es256K: { family: "ECDSA", algorithm: "ECDSA secp256k1 with SHA-256", parameters: "secp256k1", key_bits: 256, function: "signature" },
  Es384: { family: "ECDSA", algorithm: "ECDSA P-384 with SHA-384", parameters: "P-384", key_bits: 384, function: "signature" },
  Es512: { family: "ECDSA", algorithm: "ECDSA P-521 with SHA-512", parameters: "P-521", key_bits: 521, function: "signature" },
};
for (const hash of [256, 384, 512]) {
  signing[`Hs${hash}`] = "symmetric";
  signing[`Ps${hash}`] = { family: "RSA", algorithm: `RSASSA-PSS with SHA-${hash}`, key_bits: null, function: "signature" };
  signing[`Rs${hash}`] = { family: "RSA", algorithm: `RSASSA-PKCS1-v1_5 with SHA-${hash}`, key_bits: null, function: "signature" };
}
const encryption: AssetTable = {
  RsaOaep: { family: "RSA", algorithm: "RSA-OAEP with SHA-1", key_bits: null, function: "public_key_encryption" },
  RsaOaep256: { family: "RSA", algorithm: "RSA-OAEP with SHA-256", key_bits: null, function: "public_key_encryption" },
  Rsa1_5: { family: "RSA", algorithm: "RSAES-PKCS1-v1_5", key_bits: null, function: "public_key_encryption" },
  CkmAesKeyWrap: "symmetric", CkmAesKeyWrapPad: "symmetric",
};
for (const bits of [128, 192, 256]) {
  for (const mode of ["Cbc", "Cbcpad", "Gcm", "Kw"]) encryption[`A${bits}${mode}`] = "symmetric";
}

const create: CryptoOp["rustAlgorithm"] = {
  from: { arg: 1, fields: ["kty"] }, enums: ["KeyType"], names: keyTypes,
  size: { family: "RSA", field: "key_size" },
  refine: { family: "EC", field: "curve", enums: ["CurveName"], names: curves },
};
const sign = (arg: number): CryptoOp["rustAlgorithm"] => ({
  from: { arg, fields: ["algorithm"] }, enums: ["SignatureAlgorithm"], names: signing,
});
const encrypt = (arg: number): CryptoOp["rustAlgorithm"] => ({
  from: { arg, fields: ["algorithm"] }, enums: ["EncryptionAlgorithm"], names: encryption,
});
const managed = "Azure Key Vault holds the key; validate key type and size against vault metadata";
const operations: [string, Omit<CryptoOp, "api">][] = [
  ["create_key", { operation: "keygen", rustAlgorithm: create }],
  ["get_key", { operation: "key-export", note: "only asymmetric keys expose public material; symmetric keys return metadata" }],
  ["sign", { operation: "sign", function: "signature", rustAlgorithm: sign(1) }],
  ["verify", { operation: "verify", function: "signature", rustAlgorithm: sign(2) }],
  ["encrypt", { operation: "encrypt", function: "public_key_encryption", rustAlgorithm: encrypt(1) }],
  ["decrypt", { operation: "decrypt", function: "public_key_encryption", rustAlgorithm: encrypt(2) }],
  ["wrap_key", { operation: "encrypt", function: "public_key_encryption", rustAlgorithm: encrypt(1) }],
  ["unwrap_key", { operation: "decrypt", function: "public_key_encryption", rustAlgorithm: encrypt(2) }],
];
const SECURITY: LibrarySecurity = {
  library: { name: "azure_security_keyvault_keys", ecosystem: "crates", modules: ["azure_security_keyvault_keys"], modeledFor: "1.x" },
  rust: {
    crate: "azure_security_keyvault_keys", kind: "multi", exactOps: true, note: managed,
    exports: ["KeyClient", "clients::KeyClient", "models::KeyType", "models::CurveName", "models::SignatureAlgorithm", "models::EncryptionAlgorithm"],
    returns: { "KeyClient::new": { type: "KeyClient", fallible: true }, "clients::KeyClient::new": { type: "clients::KeyClient", fallible: true } },
  },
  crypto: ["KeyClient", "clients::KeyClient"].flatMap((client) => operations.map(([method, op]) => ({
    api: `${client}().${method}`, protocol: "KMS (Azure Key Vault)", managed, ...op,
  }))),
};

export function azureSecurityKeyvaultKeys() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default azureSecurityKeyvaultKeys;
