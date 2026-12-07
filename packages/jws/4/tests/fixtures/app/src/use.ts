import * as lib from "jws";
import { createVerify as makeVerifier, sign as jwsSign } from "jws";

export async function use(payload: any, key: any, token: any) {
  lib.sign({ header: { alg: "RS256" }, payload, privateKey: key });
  lib.createSign({ header: { alg: "ES256" }, payload, privateKey: key });
  lib.verify(token, "RS256", key);
  lib.createVerify({ algorithm: "ES256", publicKey: key, signature: token });
  lib.decode(token);
  lib.isValid(token);
  jwsSign({ header: { alg: "PS256" }, payload, secret: key });
  makeVerifier({ algorithm: "PS256", key, signature: token });
}
