import * as lib from "google-auth-library";

export async function use(a: any, b: any, c: any) {
  const v0_0 = new lib.OAuth2Client(a);
  v0_0.verifyIdToken(a, b, c);
  new lib.JWT(a, b, c);
  const v2_0 = new lib.GoogleAuth(a);
  v2_0.sign(a, b, c);
  const v3_0 = new lib.OAuth2Client(a);
  v3_0.verifySignedJwtWithCertsAsync(a, b, c);
}
