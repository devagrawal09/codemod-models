import * as lib from "@noble/curves/ed25519.js";

export async function use(a: any, b: any, c: any) {
  lib.ed25519.sign(a, b, c);
  lib.ed25519.verify(a, b, c);
  lib.ed25519.getPublicKey(a, b, c);
  lib.ed25519.keygen(a, b, c);
  lib.ed25519.utils.randomSecretKey(a, b, c);
  lib.ed25519.utils.randomPrivateKey(a, b, c);
  lib.ed25519ctx.sign(a, b, c);
  lib.ed25519ctx.verify(a, b, c);
  lib.ed25519ctx.getPublicKey(a, b, c);
  lib.ed25519ctx.keygen(a, b, c);
  lib.ed25519ctx.utils.randomSecretKey(a, b, c);
  lib.ed25519ctx.utils.randomPrivateKey(a, b, c);
  lib.ed25519ph.sign(a, b, c);
  lib.ed25519ph.verify(a, b, c);
  lib.ed25519ph.getPublicKey(a, b, c);
  lib.ed25519ph.keygen(a, b, c);
  lib.ed25519ph.utils.randomSecretKey(a, b, c);
  lib.ed25519ph.utils.randomPrivateKey(a, b, c);
  lib.x25519.getSharedSecret(a, b, c);
  lib.x25519.scalarMult(a, b, c);
  lib.x25519.scalarMultBase(a, b, c);
  lib.x25519.getPublicKey(a, b, c);
  lib.x25519.keygen(a, b, c);
  lib.x25519.utils.randomSecretKey(a, b, c);
  lib.x25519.utils.randomPrivateKey(a, b, c);
  lib.edwardsToMontgomeryPub(a, b, c);
  lib.edwardsToMontgomery(a, b, c);
  lib.edwardsToMontgomeryPriv(a, b, c);
  lib.ed25519.utils.toMontgomery(a, b, c);
  lib.ed25519.utils.toMontgomerySecret(a, b, c);
}
