import * as lib from "ipaddr.js";

export async function use(a: any, b: any, c: any) {
  const v0_0 = lib.process(a);
  v0_0.range(a, b, c);
  lib.subnetMatch(a, b, c);
  const v2_0 = lib.parse(a);
  v2_0.match(a, b, c);
  const v3_0 = lib.process(a);
  v3_0.match(a, b, c);
  const v4_0 = lib.IPv4.parse(a);
  v4_0.range(a, b, c);
  const v5_0 = lib.IPv6.parse(a);
  v5_0.range(a, b, c);
  const v6_0 = lib.parse(a);
  v6_0.range(a, b, c);
}
