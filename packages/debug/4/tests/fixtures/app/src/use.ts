import libDefault from "debug";
import * as lib from "debug";

export async function use(a: any, b: any, c: any) {
  const v0_0 = libDefault(a);
  v0_0(a);
  const v1_0 = libDefault(a);
  const v1_1 = v1_0.extend(a);
  v1_1(a);
}
