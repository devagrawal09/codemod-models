import * as lib from "@noble/curves/secp256k1.js";

export async function use(a: any, b: any, c: any) {
  lib.secp256k1.sign(a, b, c);
  lib.secp256k1.verify(a, b, c);
  lib.secp256k1.recoverPublicKey(a, b, c);
  lib.secp256k1.getPublicKey(a, b, c);
  lib.secp256k1.getSharedSecret(a, b, c);
  lib.secp256k1.keygen(a, b, c);
  lib.secp256k1.utils.randomSecretKey(a, b, c);
  lib.secp256k1.Signature.fromBytes(a, b, c);
  lib.secp256k1.Signature.fromHex(a, b, c);
  lib.schnorr.sign(a, b, c);
  lib.schnorr.verify(a, b, c);
  lib.schnorr.getPublicKey(a, b, c);
  lib.schnorr.keygen(a, b, c);
  lib.schnorr.utils.randomSecretKey(a, b, c);
}
