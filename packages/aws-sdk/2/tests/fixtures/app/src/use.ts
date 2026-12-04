import * as lib from "aws-sdk";

export async function use(a: any, b: any, c: any) {
  const v0_0 = new lib.KMS(a);
  v0_0.sign(a, b, c);
  const v1_0 = new lib.KMS(a);
  v1_0.verify(a, b, c);
  const v2_0 = new lib.KMS(a);
  v2_0.encrypt(a, b, c);
  const v3_0 = new lib.KMS(a);
  v3_0.decrypt(a, b, c);
  const v4_0 = new lib.KMS(a);
  v4_0.reEncrypt(a, b, c);
  const v5_0 = new lib.KMS(a);
  v5_0.createKey(a, b, c);
  const v6_0 = new lib.KMS(a);
  v6_0.generateDataKeyPair(a, b, c);
}
