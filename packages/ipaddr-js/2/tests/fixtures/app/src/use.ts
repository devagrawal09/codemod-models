import * as lib from "ipaddr.js";

export async function use(a: any, b: any, c: any) {
  const v0_0 = lib.parse(a);
  v0_0.range(a, b, c);
  const v1_0 = lib.process(a);
  v1_0.range(a, b, c);
  lib.subnetMatch(a, b, c);
  const v3_0 = lib.parse(a);
  v3_0.match(a, b, c);
  const v4_0 = lib.process(a);
  v4_0.match(a, b, c);
}
