import * as lib from "@google-cloud/kms";

export async function use(a: any, b: any, c: any) {
  const v0_0 = new lib.KeyManagementServiceClient(a);
  v0_0.createCryptoKey(a, b, c);
  const v1_0 = new lib.KeyManagementServiceClient(a);
  v1_0.createCryptoKeyVersion(a, b, c);
  const v2_0 = new lib.KeyManagementServiceClient(a);
  v2_0.importCryptoKeyVersion(a, b, c);
  const v3_0 = new lib.KeyManagementServiceClient(a);
  v3_0.createImportJob(a, b, c);
  const v4_0 = new lib.KeyManagementServiceClient(a);
  v4_0.asymmetricSign(a, b, c);
  const v5_0 = new lib.KeyManagementServiceClient(a);
  v5_0.asymmetricDecrypt(a, b, c);
  const v6_0 = new lib.KeyManagementServiceClient(a);
  v6_0.decapsulate(a, b, c);
  const v7_0 = new lib.KeyManagementServiceClient(a);
  v7_0.encrypt(a, b, c);
  const v8_0 = new lib.KeyManagementServiceClient(a);
  v8_0.decrypt(a, b, c);
  const v9_0 = new lib.KeyManagementServiceClient(a);
  v9_0.rawEncrypt(a, b, c);
  const v10_0 = new lib.KeyManagementServiceClient(a);
  v10_0.rawDecrypt(a, b, c);
  const v11_0 = new lib.KeyManagementServiceClient(a);
  v11_0.macSign(a, b, c);
  const v12_0 = new lib.KeyManagementServiceClient(a);
  v12_0.macVerify(a, b, c);
  const v13_0 = new lib.KeyManagementServiceClient(a);
  v13_0.generateRandomBytes(a, b, c);
}
