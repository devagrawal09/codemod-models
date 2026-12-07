import libDefault from "node-vault";
import * as lib from "node-vault";

export async function use(a: any, b: any, c: any) {
  const v0_0 = libDefault(a);
  v0_0.encryptData(a, b, c);
  const v1_0 = libDefault(a);
  v1_0.decryptData(a, b, c);
  libDefault(a, b, c);
}
