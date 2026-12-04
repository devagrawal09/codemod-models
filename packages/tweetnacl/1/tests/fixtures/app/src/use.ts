import * as lib from "tweetnacl";

export async function use(a: any, b: any, c: any) {
  lib.sign(a, b, c);
  lib.sign.detached(a, b, c);
  lib.sign.open(a, b, c);
  lib.sign.detached.verify(a, b, c);
  lib.sign.keyPair(a, b, c);
  lib.sign.keyPair.fromSecretKey(a, b, c);
  lib.sign.keyPair.fromSeed(a, b, c);
  lib.box(a, b, c);
  lib.box.open(a, b, c);
  lib.box.before(a, b, c);
  lib.scalarMult(a, b, c);
  lib.scalarMult.base(a, b, c);
  lib.box.keyPair(a, b, c);
  lib.box.keyPair.fromSecretKey(a, b, c);
  lib.secretbox(a, b, c);
  lib.secretbox.open(a, b, c);
  lib.box.after(a, b, c);
  lib.box.open.after(a, b, c);
  lib.hash(a, b, c);
  lib.randomBytes(a, b, c);
  lib.verify(a, b, c);
  lib.setPRNG(a, b, c);
}
