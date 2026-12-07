import * as lib from "@simplewebauthn/server";
import { verifyRegistrationResponse as verifyRegistration } from "@simplewebauthn/server";

export async function use(a: any, b: any, c: any) {
  lib.generateRegistrationOptions(a, b, c);
  lib.verifyRegistrationResponse(a, b, c);
  lib.verifyAuthenticationResponse(a, b, c);
  lib.MetadataService.initialize(a, b, c);
  const v4_0 = new lib.BaseMetadataService(a);
  v4_0.initialize(a, b, c);
  lib.generateAuthenticationOptions(a, b, c);
  new lib.BaseMetadataService(a, b, c);
  lib.MetadataService.getStatement(a, b, c);
  const v8_0 = new lib.BaseMetadataService(a);
  v8_0.getStatement(a, b, c);
  lib.SettingsService.setRootCertificates(a, b, c);
  lib.SettingsService.getRootCertificates(a, b, c);
  verifyRegistration(a, b, c);
}
