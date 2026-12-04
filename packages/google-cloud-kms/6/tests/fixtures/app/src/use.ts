import * as lib from "@google-cloud/kms";

export async function use(a: any, b: any, c: any) {
  const v0_0 = new lib.KeyManagementServiceClient(a);
  v0_0.createCryptoKey(a, b, c);
  const v1_0 = new lib.KeyManagementServiceClient(a);
  v1_0.importCryptoKeyVersion(a, b, c);
  const v2_0 = new lib.KeyManagementServiceClient(a);
  v2_0.asymmetricSign(a, b, c);
  const v3_0 = new lib.KeyManagementServiceClient(a);
  v3_0.asymmetricDecrypt(a, b, c);
  const v4_0 = new lib.KeyManagementServiceClient(a);
  v4_0.encrypt(a, b, c);
  const v5_0 = new lib.KeyManagementServiceClient(a);
  v5_0.decrypt(a, b, c);
  const v6_0 = new lib.KeyManagementServiceClient(a);
  v6_0.macSign(a, b, c);
  const v7_0 = new lib.KeyManagementServiceClient(a);
  v7_0.macVerify(a, b, c);
  const v8_0 = new lib.KeyManagementServiceClient(a);
  v8_0.generateRandomBytes(a, b, c);
}
