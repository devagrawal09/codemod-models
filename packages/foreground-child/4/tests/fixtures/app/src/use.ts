import libDefault from "foreground-child";
import * as lib from "foreground-child";

export async function use(a: any, b: any, c: any) {
  lib.foregroundChild(a, b, c);
  libDefault(a, b, c);
}
