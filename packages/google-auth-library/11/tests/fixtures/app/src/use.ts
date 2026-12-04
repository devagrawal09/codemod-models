import * as lib from "google-auth-library";

export async function use(a: any, b: any, c: any) {
  const v0_0 = new lib.OAuth2Client(a);
  v0_0.verifyIdToken(a, b, c);
  new lib.JWT(a, b, c);
  new lib.JWTAccess(a, b, c);
  new lib.GoogleToken(a, b, c);
  new lib.GdchClient(a, b, c);
  const v5_0 = new lib.GoogleAuth(a);
  v5_0.sign(a, b, c);
  const v6_0 = new lib.OAuth2Client(a);
  v6_0.verifySignedJwtWithCertsAsync(a, b, c);
}
