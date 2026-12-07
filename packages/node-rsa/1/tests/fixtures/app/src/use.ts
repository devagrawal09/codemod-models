import libDefault from "node-rsa";
import * as lib from "node-rsa";
import { default as Rsa } from "node-rsa";

export async function use(a: any, b: any, c: any) {
  new libDefault(a, b, c);
  const v1_0 = new libDefault(a);
  v1_0.generateKeyPair(a, b, c);
  const v2_0 = new libDefault(a);
  v2_0.importKey(a, b, c);
  const v3_0 = new libDefault(a);
  v3_0.exportKey(a, b, c);
  const v4_0 = new libDefault(a);
  v4_0.encrypt(a, b, c);
  const v5_0 = new libDefault(a);
  v5_0.decrypt(a, b, c);
  const v6_0 = new libDefault(a);
  v6_0.encryptPrivate(a, b, c);
  const v7_0 = new libDefault(a);
  v7_0.decryptPublic(a, b, c);
  const v8_0 = new libDefault(a);
  v8_0.sign(a, b, c);
  const v9_0 = new libDefault(a);
  v9_0.verify(a, b, c);
  const v10_0 = new libDefault(a);
  v10_0.setOptions(a, b, c);
  const v11_0 = new libDefault(a);
  v11_0.isPrivate(a, b, c);
  const v12_0 = new libDefault(a);
  v12_0.isPublic(a, b, c);
  const v13_0 = new libDefault(a);
  v13_0.isEmpty(a, b, c);
  const v14_0 = new libDefault(a);
  v14_0.getKeySize(a, b, c);
  const v15_0 = new libDefault(a);
  v15_0.getMaxMessageSize(a, b, c);
  new Rsa(a, b, c);
}
