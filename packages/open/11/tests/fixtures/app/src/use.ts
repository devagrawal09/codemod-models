import libDefault from "open";
import * as lib from "open";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  lib.openApp(a, b, c);
}
