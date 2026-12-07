import * as passport from "openid-client/passport";
import { Strategy as OidcStrategy } from "openid-client/passport";

export async function use(a: any, b: any, c: any) {
  new passport.Strategy(a, b, c);
  new OidcStrategy(a, b);
}
