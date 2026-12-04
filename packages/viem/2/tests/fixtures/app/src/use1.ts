import * as lib from "viem/actions";

export async function use(a: any, b: any, c: any) {
  lib.signMessage(a, b, c);
  lib.signTransaction(a, b, c);
  lib.signTypedData(a, b, c);
  lib.signAuthorization(a, b, c);
  lib.verifyMessage(a, b, c);
  lib.verifyTypedData(a, b, c);
  lib.verifyHash(a, b, c);
  lib.verifySiweMessage(a, b, c);
}
