import * as lib from "@noble/curves/misc.js";

export async function use(a: any, b: any, c: any) {
  lib.brainpoolP256r1.sign(a, b, c);
  lib.brainpoolP256r1.verify(a, b, c);
  lib.brainpoolP256r1.recoverPublicKey(a, b, c);
  lib.brainpoolP256r1.getPublicKey(a, b, c);
  lib.brainpoolP256r1.getSharedSecret(a, b, c);
  lib.brainpoolP256r1.keygen(a, b, c);
  lib.brainpoolP256r1.utils.randomSecretKey(a, b, c);
  lib.brainpoolP256r1.Signature.fromBytes(a, b, c);
  lib.brainpoolP256r1.Signature.fromHex(a, b, c);
  lib.brainpoolP384r1.sign(a, b, c);
  lib.brainpoolP384r1.verify(a, b, c);
  lib.brainpoolP384r1.recoverPublicKey(a, b, c);
  lib.brainpoolP384r1.getPublicKey(a, b, c);
  lib.brainpoolP384r1.getSharedSecret(a, b, c);
  lib.brainpoolP384r1.keygen(a, b, c);
  lib.brainpoolP384r1.utils.randomSecretKey(a, b, c);
  lib.brainpoolP384r1.Signature.fromBytes(a, b, c);
  lib.brainpoolP384r1.Signature.fromHex(a, b, c);
  lib.brainpoolP512r1.sign(a, b, c);
  lib.brainpoolP512r1.verify(a, b, c);
  lib.brainpoolP512r1.recoverPublicKey(a, b, c);
  lib.brainpoolP512r1.getPublicKey(a, b, c);
  lib.brainpoolP512r1.getSharedSecret(a, b, c);
  lib.brainpoolP512r1.keygen(a, b, c);
  lib.brainpoolP512r1.utils.randomSecretKey(a, b, c);
  lib.brainpoolP512r1.Signature.fromBytes(a, b, c);
  lib.brainpoolP512r1.Signature.fromHex(a, b, c);
}
