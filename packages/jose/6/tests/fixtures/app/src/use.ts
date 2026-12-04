import * as lib from "jose";

export async function use(a: any, b: any, c: any) {
  lib.jwtVerify(a, b, c);
  lib.compactVerify(a, b, c);
  lib.flattenedVerify(a, b, c);
  lib.generalVerify(a, b, c);
  lib.jwtDecrypt(a, b, c);
  new lib.SignJWT(a, b, c);
  new lib.CompactSign(a, b, c);
  new lib.FlattenedSign(a, b, c);
  new lib.GeneralSign(a, b, c);
  new lib.EncryptJWT(a, b, c);
  new lib.CompactEncrypt(a, b, c);
  new lib.FlattenedEncrypt(a, b, c);
  new lib.GeneralEncrypt(a, b, c);
  lib.compactDecrypt(a, b, c);
  lib.flattenedDecrypt(a, b, c);
  lib.generalDecrypt(a, b, c);
  lib.importSPKI(a, b, c);
  lib.importPKCS8(a, b, c);
  lib.importX509(a, b, c);
  lib.importJWK(a, b, c);
  lib.generateKeyPair(a, b, c);
  lib.generateSecret(a, b, c);
  lib.createRemoteJWKSet(a, b, c);
  lib.createLocalJWKSet(a, b, c);
  new lib.EmbeddedJWK(a, b, c);
  lib.exportJWK(a, b, c);
  lib.exportSPKI(a, b, c);
  lib.exportPKCS8(a, b, c);
  lib.calculateJwkThumbprint(a, b, c);
  lib.calculateJwkThumbprintUri(a, b, c);
  lib.decodeJwt(a, b, c);
  lib.decodeProtectedHeader(a, b, c);
  new lib.UnsecuredJWT(a, b, c);
  lib.UnsecuredJWT.decode(a, b, c);
}
