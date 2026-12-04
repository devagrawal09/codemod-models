import * as lib from "cookie";

export async function use(a: any, b: any, c: any) {
  lib.stringifySetCookie(a, b, c);
}
