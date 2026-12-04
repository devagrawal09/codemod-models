import * as lib from "shell-quote";

export async function use(a: any, b: any, c: any) {
  lib.quote(a, b, c);
  lib.parse(a, b, c);
}
