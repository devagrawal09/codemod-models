import libDefault from "glob";
import * as lib from "glob";

export async function use(a: any, b: any, c: any) {
  lib.glob(a, b, c);
  lib.globSync(a, b, c);
  lib.globStream(a, b, c);
  lib.globStreamSync(a, b, c);
  lib.globIterate(a, b, c);
  lib.globIterateSync(a, b, c);
  new lib.Glob(a, b, c);
  lib.sync(a, b, c);
  libDefault(a, b, c);
}
