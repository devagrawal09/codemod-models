import * as lib from "@aws-sdk/client-kms";

export async function use(a: any, b: any, c: any) {
  new lib.EncryptCommand(a, b, c);
  new lib.DecryptCommand(a, b, c);
  new lib.ReEncryptCommand(a, b, c);
  new lib.SignCommand(a, b, c);
  new lib.VerifyCommand(a, b, c);
  new lib.CreateKeyCommand(a, b, c);
  new lib.GenerateDataKeyPairCommand(a, b, c);
  new lib.GenerateDataKeyPairWithoutPlaintextCommand(a, b, c);
  new lib.GenerateDataKeyCommand(a, b, c);
  new lib.GenerateRandomCommand(a, b, c);
  new lib.GenerateMacCommand(a, b, c);
  new lib.VerifyMacCommand(a, b, c);
}
