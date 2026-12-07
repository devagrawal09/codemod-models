import libDefault from "node-vault";
import * as lib from "node-vault";

export async function use(a: any, b: any, c: any) {
  const v0_0 = libDefault(a);
  v0_0.transitCreateKey(a, b, c);
  const v1_0 = libDefault(a);
  v1_0.encryptData(a, b, c);
  const v2_0 = libDefault(a);
  v2_0.decryptData(a, b, c);
  const v3_0 = libDefault(a);
  v3_0.rewrapData(a, b, c);
  libDefault(a, b, c);
}
