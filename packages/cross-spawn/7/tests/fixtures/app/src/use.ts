import libDefault from "cross-spawn";
import * as lib from "cross-spawn";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  lib.spawn(a, b, c);
  lib.sync(a, b, c);
}
