import libDefault from "aws-sdk/clients/kms";
import * as lib from "aws-sdk/clients/kms";

export async function use(a: any, b: any, c: any) {
  const v10_0 = libDefault(a);
  v10_0.sign(a, b, c);
  const v11_0 = libDefault(a);
  v11_0.verify(a, b, c);
  const v12_0 = libDefault(a);
  v12_0.encrypt(a, b, c);
  const v13_0 = libDefault(a);
  v13_0.decrypt(a, b, c);
  const v14_0 = libDefault(a);
  v14_0.reEncrypt(a, b, c);
  const v15_0 = libDefault(a);
  v15_0.createKey(a, b, c);
  const v16_0 = libDefault(a);
  v16_0.generateDataKeyPair(a, b, c);
  const v17_0 = libDefault(a);
  v17_0.generateDataKeyPairWithoutPlaintext(a, b, c);
  const v18_0 = libDefault(a);
  v18_0.deriveSharedSecret(a, b, c);
  const v19_0 = libDefault(a);
  v19_0.getParametersForImport(a, b, c);
}
