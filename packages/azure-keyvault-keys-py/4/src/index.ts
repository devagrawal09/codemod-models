import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const kw = (option: string): Arg => ({ arg: -1, option });
const arg = (position: number, option: string): Arg => ({ arg: position, option });
const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null });
const ec = (algorithm: string, key_bits: number | null = null, parameters?: string): Asset =>
  ({ family: "ECC", algorithm, key_bits, parameters });
const keyTypes: AssetTable = { RSA: rsa("RSA"), "RSA-HSM": rsa("RSA"), EC: ec("ECC"), "EC-HSM": ec("ECC"), oct: "symmetric", "oct-HSM": "symmetric", rsa_hsm: rsa("RSA"), ec_hsm: ec("ECC"), oct_hsm: "symmetric" };
const curves: AssetTable = Object.fromEntries([
  ["p_256", "P-256", 256], ["p_384", "P-384", 384], ["p_521", "P-521", 521], ["p_256_k", "secp256k1", 256],
].flatMap(([member, name, bits]) => {
  const asset = ec(`ECC ${name}`, Number(bits), String(name));
  return [[member, asset], [name === "secp256k1" ? "P-256K" : name, asset]];
}));
export const SIGNATURE_ALGORITHMS: AssetTable = {
  ...Object.fromEntries([256, 384, 512].flatMap((sha) => [
    [`PS${sha}`, rsa(`RSASSA-PSS with SHA-${sha}`)],
    [`RS${sha}`, rsa(`RSASSA-PKCS1-v1_5 with SHA-${sha}`)],
    [`ES${sha}`, { family: "ECDSA", algorithm: `ECDSA with SHA-${sha}`, key_bits: sha === 512 ? 521 : sha, parameters: `P-${sha === 512 ? 521 : sha}` }],
    [`HS${sha}`, "symmetric"],
  ])),
  es256_k: { family: "ECDSA", algorithm: "ECDSA secp256k1 with SHA-256", key_bits: 256, parameters: "secp256k1" },
};
SIGNATURE_ALGORITHMS.ES256K = SIGNATURE_ALGORITHMS.es256_k!;
const RSA_ENCRYPTION: AssetTable = {
  "RSA-OAEP": rsa("RSA-OAEP with SHA-1"), rsa_oaep: rsa("RSA-OAEP with SHA-1"),
  "RSA-OAEP-256": rsa("RSA-OAEP with SHA-256"), rsa_oaep_256: rsa("RSA-OAEP with SHA-256"),
  RSA1_5: rsa("RSAES-PKCS1-v1_5"),
};
export const ENCRYPTION_ALGORITHMS: AssetTable = {
  ...RSA_ENCRYPTION,
  ...Object.fromEntries([128, 192, 256].flatMap((bits) => ["GCM", "CBC", "CBCPAD"].flatMap((mode) =>
    [[`A${bits}${mode}`, "symmetric"], [`a${bits}_${mode}`, "symmetric"]]))),
};
const WRAP_ALGORITHMS: AssetTable = {
  ...RSA_ENCRYPTION,
  A128KW: "symmetric", A192KW: "symmetric", A256KW: "symmetric",
  aes_128: "symmetric", aes_192: "symmetric", aes_256: "symmetric",
  CKM_AES_KEY_WRAP: "symmetric", CKM_AES_KEY_WRAP_PAD: "symmetric",
};
const keyClients = ["keyvault.keys.KeyClient", "keyvault.keys.aio.KeyClient"];
const cryptoClients = ["keyvault.keys.crypto.CryptographyClient", "keyvault.keys.crypto.aio.CryptographyClient"];
const protocol = "KMS (Azure Key Vault Keys)";
const managed = "Azure Key Vault";
const crypto = (path: string, method: string, operation: CryptoOp["operation"], names: AssetTable): CryptoOp =>
  ({ api: `${path}().${method}`, operation, protocol, algorithm: [{ from: arg(0, "algorithm"), names }] });
const security: LibrarySecurity = {
  library: { name: "azure-keyvault-keys", ecosystem: "pypi", modules: ["azure.keyvault.keys"], modeledFor: "4.12.x" },
  types: Object.fromEntries([...keyClients, ...cryptoClients].map((path) => [`${path}()`, [path.split(".").at(-1)!]])),
  crypto: [
    ...keyClients.flatMap((path): CryptoOp[] => [
      { api: `${path}().create_key`, operation: "keygen", function: "other", protocol, managed, algorithm: [{ from: arg(1, "key_type"), names: keyTypes }], keySize: kw("size"), curve: kw("curve") },
      { api: `${path}().create_rsa_key`, operation: "keygen", function: "other", protocol, managed, algorithm: [{ fixed: rsa("RSA") }], keySize: kw("size") },
      { api: `${path}().create_ec_key`, operation: "keygen", function: "other", protocol, managed, algorithm: [{ from: kw("curve"), names: curves }, { fixed: ec("ECC") }] },
      { api: `${path}().create_oct_key`, operation: "keygen", protocol, scope: "symmetric" },
    ]),
    ...cryptoClients.flatMap((path) => [
      crypto(path, "sign", "sign", SIGNATURE_ALGORITHMS), crypto(path, "verify", "verify", SIGNATURE_ALGORITHMS),
      crypto(path, "encrypt", "encrypt", ENCRYPTION_ALGORITHMS), crypto(path, "decrypt", "decrypt", ENCRYPTION_ALGORITHMS),
      crypto(path, "wrap_key", "encrypt", WRAP_ALGORITHMS), crypto(path, "unwrap_key", "decrypt", WRAP_ALGORITHMS),
    ]),
  ],
  inert: [...keyClients, ...cryptoClients, ...keyClients.map((path) => `${path}().get_key`)],
};

export const azureKeyvaultKeysPy = () => ({ security: (): LibrarySecurity[] => [security] });
export default azureKeyvaultKeysPy;
