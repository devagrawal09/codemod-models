import * as lib from "rimraf";

export async function use(a: any, b: any, c: any) {
  lib.rimraf(a, b, c);
  lib.rimrafSync(a, b, c);
  lib.sync(a, b, c);
  lib.native(a, b, c);
  lib.nativeSync(a, b, c);
  lib.manual(a, b, c);
  lib.manualSync(a, b, c);
  lib.windows(a, b, c);
  lib.windowsSync(a, b, c);
  lib.posix(a, b, c);
  lib.posixSync(a, b, c);
  lib.moveRemove(a, b, c);
  lib.moveRemoveSync(a, b, c);
  lib.rimraf.sync(a, b, c);
  lib.native.sync(a, b, c);
  lib.manual.sync(a, b, c);
  lib.windows.sync(a, b, c);
  lib.posix.sync(a, b, c);
  lib.moveRemove.sync(a, b, c);
}
