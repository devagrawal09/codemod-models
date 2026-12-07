import libDefault from "fast-glob";
import * as lib from "fast-glob";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  lib.glob(a, b, c);
  lib.globSync(a, b, c);
  lib.globStream(a, b, c);
  lib.async(a, b, c);
  lib.sync(a, b, c);
  lib.stream(a, b, c);
  lib.escapePath(a, b, c);
  lib.convertPathToPattern(a, b, c);
  lib.posix.escapePath(a, b, c);
  lib.posix.convertPathToPattern(a, b, c);
  lib.win32.escapePath(a, b, c);
  lib.win32.convertPathToPattern(a, b, c);
}
