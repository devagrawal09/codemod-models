import libDefault from "next-auth";
import * as lib from "next-auth";

export async function use(a: any, b: any, c: any) {
  const v0_0 = libDefault(a);
  v0_0.auth(a, b, c);
  lib.getServerSession(a, b, c);
  lib.getToken(a, b, c);
  lib.getSession(a, b, c);
  lib.withAuth(a, b, c);
}
