import * as lib from "ip";

export async function use(a: any, b: any, c: any) {
  lib.isPrivate(a, b, c);
  lib.isPublic(a, b, c);
  lib.isLoopback(a, b, c);
  const v3_0 = lib.cidrSubnet(a);
  v3_0.contains(a, b, c);
}
