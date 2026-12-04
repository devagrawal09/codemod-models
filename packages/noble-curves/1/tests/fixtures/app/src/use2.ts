import * as lib from "@noble/curves/p384.js";

export async function use(a: any, b: any, c: any) {
  lib.p384.sign(a, b, c);
  lib.p384.verify(a, b, c);
  lib.p384.recoverPublicKey(a, b, c);
  lib.p384.getPublicKey(a, b, c);
  lib.p384.getSharedSecret(a, b, c);
  lib.p384.keygen(a, b, c);
  lib.p384.utils.randomSecretKey(a, b, c);
  lib.p384.Signature.fromBytes(a, b, c);
  lib.p384.Signature.fromHex(a, b, c);
  lib.p384.utils.randomPrivateKey(a, b, c);
  lib.p384.Signature.fromCompact(a, b, c);
  lib.p384.Signature.fromDER(a, b, c);
  const v124_0 = lib.p384.sign(a);
  v124_0.recoverPublicKey(a, b, c);
  const v125_0 = lib.p384.Signature.fromCompact(a);
  const v125_1 = v125_0.addRecoveryBit(a);
  v125_1.recoverPublicKey(a, b, c);
  lib.secp384r1.sign(a, b, c);
  lib.secp384r1.verify(a, b, c);
  lib.secp384r1.recoverPublicKey(a, b, c);
  lib.secp384r1.getPublicKey(a, b, c);
  lib.secp384r1.getSharedSecret(a, b, c);
  lib.secp384r1.keygen(a, b, c);
  lib.secp384r1.utils.randomSecretKey(a, b, c);
  lib.secp384r1.Signature.fromBytes(a, b, c);
  lib.secp384r1.Signature.fromHex(a, b, c);
  lib.secp384r1.utils.randomPrivateKey(a, b, c);
  lib.secp384r1.Signature.fromCompact(a, b, c);
  lib.secp384r1.Signature.fromDER(a, b, c);
  const v138_0 = lib.secp384r1.sign(a);
  v138_0.recoverPublicKey(a, b, c);
  const v139_0 = lib.secp384r1.Signature.fromCompact(a);
  const v139_1 = v139_0.addRecoveryBit(a);
  v139_1.recoverPublicKey(a, b, c);
}
