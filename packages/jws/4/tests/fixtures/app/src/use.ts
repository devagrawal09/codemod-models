import * as lib from "jws";

export async function use(a: any, b: any, c: any) {
  lib.sign(a, b, c);
  lib.createSign(a, b, c);
  lib.verify(a, b, c);
  lib.createVerify(a, b, c);
  lib.decode(a, b, c);
  lib.isValid(a, b, c);
}
