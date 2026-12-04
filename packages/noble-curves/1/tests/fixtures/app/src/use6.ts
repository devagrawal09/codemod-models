import * as lib from "@noble/curves/ed448.js";

export async function use(a: any, b: any, c: any) {
  lib.ed448.sign(a, b, c);
  lib.ed448.verify(a, b, c);
  lib.ed448.getPublicKey(a, b, c);
  lib.ed448.keygen(a, b, c);
  lib.ed448.utils.randomSecretKey(a, b, c);
  lib.ed448.utils.randomPrivateKey(a, b, c);
  lib.ed448ph.sign(a, b, c);
  lib.ed448ph.verify(a, b, c);
  lib.ed448ph.getPublicKey(a, b, c);
  lib.ed448ph.keygen(a, b, c);
  lib.ed448ph.utils.randomSecretKey(a, b, c);
  lib.ed448ph.utils.randomPrivateKey(a, b, c);
  lib.x448.getSharedSecret(a, b, c);
  lib.x448.scalarMult(a, b, c);
  lib.x448.scalarMultBase(a, b, c);
  lib.x448.getPublicKey(a, b, c);
  lib.x448.keygen(a, b, c);
  lib.x448.utils.randomSecretKey(a, b, c);
  lib.x448.utils.randomPrivateKey(a, b, c);
  lib.edwardsToMontgomeryPub(a, b, c);
  lib.edwardsToMontgomery(a, b, c);
  lib.ed448.utils.toMontgomery(a, b, c);
}
