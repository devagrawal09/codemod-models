import libDefault from "jwa";
import * as lib from "jwa";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  const v1_0 = libDefault(a);
  v1_0.sign(a, b, c);
  const v2_0 = libDefault(a);
  v2_0.verify(a, b, c);
}
