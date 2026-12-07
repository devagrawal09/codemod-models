import libDefault from "mkdirp";
import * as lib from "mkdirp";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  lib.sync(a, b, c);
  lib.mkdirp(a, b, c);
  lib.mkdirP(a, b, c);
  lib.mkdirp.sync(a, b, c);
  lib.mkdirP.sync(a, b, c);
}
