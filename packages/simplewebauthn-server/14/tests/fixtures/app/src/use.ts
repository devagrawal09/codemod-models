import * as lib from "@simplewebauthn/server";
import { verifyRegistrationResponse as verifyRegistration } from "@simplewebauthn/server";

export async function use(a: any, b: any, c: any) {
  lib.generateRegistrationOptions(a, b, c);
  lib.getDefaultSupportedAlgorithmIDs(a, b, c);
  lib.verifyRegistrationResponse(a, b, c);
  lib.verifyAuthenticationResponse(a, b, c);
  lib.MetadataService.initialize(a, b, c);
  const v5_0 = new lib.BaseMetadataService(a);
  v5_0.initialize(a, b, c);
  lib.generateAuthenticationOptions(a, b, c);
  new lib.BaseMetadataService(a, b, c);
  lib.MetadataService.getStatement(a, b, c);
  lib.MetadataService.getProviderMetadata(a, b, c);
  const v10_0 = new lib.BaseMetadataService(a);
  v10_0.getStatement(a, b, c);
  const v11_0 = new lib.BaseMetadataService(a);
  v11_0.getProviderMetadata(a, b, c);
  lib.ConvenienceMetadataService.initialize(a, b, c);
  lib.ConvenienceMetadataService.getProviderMetadata(a, b, c);
  new lib.BaseConvenienceMetadataService(a, b, c);
  lib.SettingsService.setRootCertificates(a, b, c);
  lib.SettingsService.getRootCertificates(a, b, c);
  lib.SettingsService.runtimeSupportsPQC(a, b, c);
  new lib.SimpleWebAuthnError(a, b, c);
  new lib.PQCNotSupportedError(a, b, c);
  verifyRegistration(a, b, c);
}
