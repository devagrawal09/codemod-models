import libDefault from "basic-auth";
import * as lib from "basic-auth";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  lib.parse(a, b, c);
}
