import * as jose from "jose";

export async function check(token, key, jwk) {
  const verified = await jose.jwtVerify(token, key, { algorithms: ["RS256"] }); const thumbprint = await jose.calculateJwkThumbprint(jwk);
  return { verified, thumbprint };
}

export function checkFromRoute(token, key, jwk) {
  return check(token, key, jwk);
}

export async function lookalikes(service, token, key) {
  return [await service.jwtVerify(token, key), await service.calculateJwkThumbprint(key)];
}
