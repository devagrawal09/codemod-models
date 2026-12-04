import libDefault from "glob";
import * as lib from "glob";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  lib.glob(a, b, c);
  lib.sync(a, b, c);
  new lib.Glob(a, b, c);
  new lib.GlobSync(a, b, c);
}
