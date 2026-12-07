import * as lib from "execa";

export async function use(a: any, b: any, c: any) {
  lib.execa(a, b, c);
  lib.execaSync(a, b, c);
  lib.execaNode(a, b, c);
  lib.$(a, b, c);
  lib.$.sync(a, b, c);
  lib.$.s(a, b, c);
  const v6_0 = lib.execa(a);
  v6_0(a);
  lib.execaCommand(a, b, c);
  lib.execaCommandSync(a, b, c);
  lib.parseCommandString(a, b, c);
}
