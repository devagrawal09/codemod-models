import * as lib from "cross-spawn";

export async function use(a: any, b: any, c: any) {
  lib.spawn(a, b, c);
  lib.spawnSync(a, b, c);
}
