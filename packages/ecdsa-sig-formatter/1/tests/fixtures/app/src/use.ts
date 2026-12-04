import * as lib from "ecdsa-sig-formatter";

export async function use(a: any, b: any, c: any) {
  lib.derToJose(a, b, c);
  lib.joseToDer(a, b, c);
}
