import libDefault from "filenamify";
import * as lib from "filenamify";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  lib.filenamifyPath(a, b, c);
}
