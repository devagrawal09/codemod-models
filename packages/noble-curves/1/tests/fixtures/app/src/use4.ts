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
  lib.secp256k1.utils.randomPrivateKey(a, b, c);
  lib.secp256k1.Signature.fromCompact(a, b, c);
  lib.secp256k1.Signature.fromDER(a, b, c);
  const v180_0 = lib.secp256k1.sign(a);
  v180_0.recoverPublicKey(a, b, c);
  const v181_0 = lib.secp256k1.Signature.fromCompact(a);
  const v181_1 = v181_0.addRecoveryBit(a);
  v181_1.recoverPublicKey(a, b, c);
  lib.schnorr.sign(a, b, c);
  lib.schnorr.verify(a, b, c);
  lib.schnorr.getPublicKey(a, b, c);
  lib.schnorr.keygen(a, b, c);
  lib.schnorr.utils.randomSecretKey(a, b, c);
  lib.schnorr.utils.randomPrivateKey(a, b, c);
}
