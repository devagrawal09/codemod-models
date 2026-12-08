import type { Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "public_key_encryption" });
export const WRAPPING_ALGORITHMS: AssetTable = {
  RSA_PKCS1: rsa("RSAES-PKCS1-v1_5"),
  ...Object.fromEntries([1, 256, 384, 512].map((bits) => [`RSA_OAEP_SHA${bits}_MGF1`, rsa(`RSA-OAEP with SHA-${bits}`)])),
  ...Object.fromEntries([128, 192, 256].map((bits) => [`AES_${bits}_GCM_IV12_TAG16_NO_PADDING`, "symmetric"])),
};
const wrapping = "internal.crypto.wrapping_keys.WrappingKey";
const mpl = ["mpl.AwsCryptographicMaterialProviders", "mpl.client.AwsCryptographicMaterialProviders"];
const records = ["mpl.models.CreateRawRsaKeyringInput", "mpl.models.CreateAwsKmsRsaKeyringInput"];
const rawPadding: AssetTable = {
  PKCS1: rsa("RSAES-PKCS1-v1_5"),
  ...Object.fromEntries([1, 256, 384, 512].map((bits) => [`OAEP_SHA${bits}_MGF1`, rsa(`RSA-OAEP with SHA-${bits}`)])),
};
const kmsPadding: AssetTable = { RSAES_OAEP_SHA_1: rsa("RSAES-OAEP with SHA-1"), RSAES_OAEP_SHA_256: rsa("RSAES-OAEP with SHA-256") };
const security: LibrarySecurity = {
  library: { name: "aws-encryption-sdk", ecosystem: "pypi", modules: ["aws_encryption_sdk", "aws_cryptographic_material_providers.mpl"], modeledFor: "4.0.x + optional MPL 1.11.x" },
  types: Object.fromEntries([
    [`${wrapping}()`, ["WrappingKey"]],
    ...mpl.map((path) => [`${path}()`, ["AwsCryptographicMaterialProviders"]]),
  ]),
  recordTypes: records,
  crypto: [
    {
      api: wrapping, operation: "key-import",
      algorithm: [{ from: { arg: 0, option: "wrapping_algorithm" }, names: WRAPPING_ALGORITHMS }],
      function: "public_key_encryption",
    },
    ...mpl.flatMap((path): CryptoOp[] => ["create_aws_kms_rsa_keyring", "create_raw_rsa_keyring"].map((method) => ({
      api: `${path}().${method}`, operation: "key-import", algorithm: [
        method === "create_raw_rsa_keyring"
          ? { from: { arg: 0, option: ["input", "padding_scheme"] }, names: rawPadding }
          : { from: { arg: 0, option: ["input", "encryption_algorithm"] }, names: kmsPadding },
        { fixed: rsa("RSA") },
      ],
      note: "The RSA keyring wraps data keys; the supplied RSA key determines the size",
    }))),
  ],
  inert: [
    "key_providers.raw.RawMasterKey", "key_providers.raw.RawMasterKeyConfig", "key_providers.raw.RawMasterKeyProvider",
    "key_providers.kms.StrictAwsKmsMasterKeyProvider", "key_providers.kms.DiscoveryAwsKmsMasterKeyProvider",
    ...mpl.flatMap((path) => [path, ...["create_raw_aes_keyring", "create_aws_kms_keyring", "create_aws_kms_multi_keyring"].map((name) => `${path}().${name}`)]),
    ...records, "mpl.models.CreateRawAesKeyringInput", "mpl.config.MaterialProvidersConfig",
  ],
};

export const awsEncryptionSdk = () => ({ security: (): LibrarySecurity[] => [security] });
export default awsEncryptionSdk;
