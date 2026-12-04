import libDefault from "postgres";
import * as lib from "postgres";

export async function use(a: any, b: any, c: any) {
  const v0_0 = libDefault(a);
  v0_0.unsafe(a, b, c);
  const v1_0 = libDefault(a);
  v1_0.file(a, b, c);
  const v2_0 = libDefault(a);
  v2_0(a);
}
