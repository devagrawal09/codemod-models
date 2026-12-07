import * as lib from "shlex";

export async function use(a: any, b: any, c: any) {
  lib.quote(a, b, c);
  lib.join(a, b, c);
  lib.split(a, b, c);
}
