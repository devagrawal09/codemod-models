import * as lib from "passport";

export async function use(a: any, b: any, c: any) {
  lib.authenticate(a, b, c);
  lib.authorize(a, b, c);
  const v2_0 = new lib.Passport(a);
  v2_0.authenticate(a, b, c);
  const v3_0 = new lib.Passport(a);
  v3_0.authorize(a, b, c);
  const v4_0 = new lib.Authenticator(a);
  v4_0.authenticate(a, b, c);
  const v5_0 = new lib.Authenticator(a);
  v5_0.authorize(a, b, c);
}
