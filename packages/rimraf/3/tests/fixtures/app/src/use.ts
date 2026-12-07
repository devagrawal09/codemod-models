import libDefault from "rimraf";
import * as lib from "rimraf";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  lib.sync(a, b, c);
}
