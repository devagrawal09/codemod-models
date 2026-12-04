import * as lib from "@noble/curves/p256.js";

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
  lib.p256.utils.randomPrivateKey(a, b, c);
  lib.p256.Signature.fromCompact(a, b, c);
  lib.p256.Signature.fromDER(a, b, c);
  const v96_0 = lib.p256.sign(a);
  v96_0.recoverPublicKey(a, b, c);
  const v97_0 = lib.p256.Signature.fromCompact(a);
  const v97_1 = v97_0.addRecoveryBit(a);
  v97_1.recoverPublicKey(a, b, c);
  lib.secp256r1.sign(a, b, c);
  lib.secp256r1.verify(a, b, c);
  lib.secp256r1.recoverPublicKey(a, b, c);
  lib.secp256r1.getPublicKey(a, b, c);
  lib.secp256r1.getSharedSecret(a, b, c);
  lib.secp256r1.keygen(a, b, c);
  lib.secp256r1.utils.randomSecretKey(a, b, c);
  lib.secp256r1.Signature.fromBytes(a, b, c);
  lib.secp256r1.Signature.fromHex(a, b, c);
  lib.secp256r1.utils.randomPrivateKey(a, b, c);
  lib.secp256r1.Signature.fromCompact(a, b, c);
  lib.secp256r1.Signature.fromDER(a, b, c);
  const v110_0 = lib.secp256r1.sign(a);
  v110_0.recoverPublicKey(a, b, c);
  const v111_0 = lib.secp256r1.Signature.fromCompact(a);
  const v111_1 = v111_0.addRecoveryBit(a);
  v111_1.recoverPublicKey(a, b, c);
}
