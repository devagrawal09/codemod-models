import * as elliptic from "elliptic";
import * as jose from "node-jose";

/** Tier-2 npm: the curve is in the call, not a library default. */
export function curve() {
  return new elliptic.ec("p256");
}

/** Absent rule: createKey("RSA") with no size is the library's 2048-bit default. */
export function rsaKey() {
  return jose.JWK.createKey("RSA");
}
