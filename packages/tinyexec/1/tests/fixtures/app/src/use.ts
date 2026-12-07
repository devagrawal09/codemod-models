import * as lib from "tinyexec";

export async function use(a: any, b: any, c: any) {
  lib.x(a, b, c);
  lib.exec(a, b, c);
  lib.xSync(a, b, c);
}
