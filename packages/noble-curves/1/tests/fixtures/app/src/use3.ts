import * as lib from "@noble/curves/p521.js";

export async function use(a: any, b: any, c: any) {
  lib.p521.sign(a, b, c);
  lib.p521.verify(a, b, c);
  lib.p521.recoverPublicKey(a, b, c);
  lib.p521.getPublicKey(a, b, c);
  lib.p521.getSharedSecret(a, b, c);
  lib.p521.keygen(a, b, c);
  lib.p521.utils.randomSecretKey(a, b, c);
  lib.p521.Signature.fromBytes(a, b, c);
  lib.p521.Signature.fromHex(a, b, c);
  lib.p521.utils.randomPrivateKey(a, b, c);
  lib.p521.Signature.fromCompact(a, b, c);
  lib.p521.Signature.fromDER(a, b, c);
  const v152_0 = lib.p521.sign(a);
  v152_0.recoverPublicKey(a, b, c);
  const v153_0 = lib.p521.Signature.fromCompact(a);
  const v153_1 = v153_0.addRecoveryBit(a);
  v153_1.recoverPublicKey(a, b, c);
  lib.secp521r1.sign(a, b, c);
  lib.secp521r1.verify(a, b, c);
  lib.secp521r1.recoverPublicKey(a, b, c);
  lib.secp521r1.getPublicKey(a, b, c);
  lib.secp521r1.getSharedSecret(a, b, c);
  lib.secp521r1.keygen(a, b, c);
  lib.secp521r1.utils.randomSecretKey(a, b, c);
  lib.secp521r1.Signature.fromBytes(a, b, c);
  lib.secp521r1.Signature.fromHex(a, b, c);
  lib.secp521r1.utils.randomPrivateKey(a, b, c);
  lib.secp521r1.Signature.fromCompact(a, b, c);
  lib.secp521r1.Signature.fromDER(a, b, c);
  const v166_0 = lib.secp521r1.sign(a);
  v166_0.recoverPublicKey(a, b, c);
  const v167_0 = lib.secp521r1.Signature.fromCompact(a);
  const v167_1 = v167_0.addRecoveryBit(a);
  v167_1.recoverPublicKey(a, b, c);
}
