import * as lib from "mkdirp";

export async function use(a: any, b: any, c: any) {
  lib.mkdirp(a, b, c);
  lib.mkdirpSync(a, b, c);
  lib.sync(a, b, c);
  lib.native(a, b, c);
  lib.nativeSync(a, b, c);
  lib.manual(a, b, c);
  lib.manualSync(a, b, c);
  lib.mkdirpNative(a, b, c);
  lib.mkdirpNativeSync(a, b, c);
  lib.mkdirpManual(a, b, c);
  lib.mkdirpManualSync(a, b, c);
  lib.mkdirp.sync(a, b, c);
  lib.native.sync(a, b, c);
  lib.manual.sync(a, b, c);
  lib.mkdirpNative.sync(a, b, c);
  lib.mkdirpManual.sync(a, b, c);
}
