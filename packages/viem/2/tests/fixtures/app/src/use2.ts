import * as lib from "viem";

export async function use(a: any, b: any, c: any) {
  lib.verifyMessage(a, b, c);
  lib.verifyTypedData(a, b, c);
  lib.verifyHash(a, b, c);
  lib.verifyAuthorization(a, b, c);
  lib.recoverAddress(a, b, c);
  lib.recoverMessageAddress(a, b, c);
  lib.recoverTypedDataAddress(a, b, c);
  lib.recoverPublicKey(a, b, c);
  lib.recoverTransactionAddress(a, b, c);
  lib.recoverAuthorizationAddress(a, b, c);
  lib.publicKeyToAddress(a, b, c);
  const v47_0 = lib.createWalletClient(a);
  v47_0.signMessage(a, b, c);
  const v48_0 = lib.createWalletClient(a);
  v48_0.signTransaction(a, b, c);
  const v49_0 = lib.createWalletClient(a);
  v49_0.signTypedData(a, b, c);
  const v50_0 = lib.createWalletClient(a);
  v50_0.signAuthorization(a, b, c);
  const v51_0 = lib.createPublicClient(a);
  v51_0.verifyMessage(a, b, c);
  const v52_0 = lib.createPublicClient(a);
  v52_0.verifyTypedData(a, b, c);
  const v53_0 = lib.createPublicClient(a);
  v53_0.verifyHash(a, b, c);
  const v54_0 = lib.createPublicClient(a);
  v54_0.verifySiweMessage(a, b, c);
  lib.keccak256(a, b, c);
  lib.sha256(a, b, c);
  lib.hashMessage(a, b, c);
  lib.hashTypedData(a, b, c);
  lib.ripemd160(a, b, c);
}
