import libDefault from "execa";
import * as lib from "execa";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  lib.sync(a, b, c);
  lib.node(a, b, c);
  lib.command(a, b, c);
  lib.commandSync(a, b, c);
}
