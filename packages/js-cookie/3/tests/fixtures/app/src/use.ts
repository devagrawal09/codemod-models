import * as lib from "js-cookie";

export async function use(a: any, b: any, c: any) {
  lib.set(a, b, c);
  lib.withAttributes(a, b, c);
}
