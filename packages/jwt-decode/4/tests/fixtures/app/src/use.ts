import * as lib from "jwt-decode";

export async function use(a: any, b: any, c: any) {
  lib.jwtDecode(a, b, c);
}
