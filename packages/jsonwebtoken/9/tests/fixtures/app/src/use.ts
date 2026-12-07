import * as lib from "jsonwebtoken";

export async function use(a: any, b: any, c: any) {
  lib.verify(a, b, c);
  lib.sign(a, b, c);
  lib.decode(a, b, c);
}
