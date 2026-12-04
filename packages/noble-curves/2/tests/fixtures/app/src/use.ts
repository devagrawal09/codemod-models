import * as lib from "@noble/curves/nist.js";

export async function use(a: any, b: any, c: any) {
  lib.p256.sign(a, b, c);
  lib.p256.verify(a, b, c);
  lib.p256.recoverPublicKey(a, b, c);
  lib.p256.getPublicKey(a, b, c);
  lib.p256.getSharedSecret(a, b, c);
  lib.p256.keygen(a, b, c);
  lib.p256.utils.randomSecretKey(a, b, c);
  lib.p256.Signature.fromBytes(a, b, c);
  lib.p256.Signature.fromHex(a, b, c);
  lib.p384.sign(a, b, c);
  lib.p384.verify(a, b, c);
  lib.p384.recoverPublicKey(a, b, c);
  lib.p384.getPublicKey(a, b, c);
  lib.p384.getSharedSecret(a, b, c);
  lib.p384.keygen(a, b, c);
  lib.p384.utils.randomSecretKey(a, b, c);
  lib.p384.Signature.fromBytes(a, b, c);
  lib.p384.Signature.fromHex(a, b, c);
  lib.p521.sign(a, b, c);
  lib.p521.verify(a, b, c);
  lib.p521.recoverPublicKey(a, b, c);
  lib.p521.getPublicKey(a, b, c);
  lib.p521.getSharedSecret(a, b, c);
  lib.p521.keygen(a, b, c);
  lib.p521.utils.randomSecretKey(a, b, c);
  lib.p521.Signature.fromBytes(a, b, c);
  lib.p521.Signature.fromHex(a, b, c);
}
