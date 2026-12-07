import { COSEALG, generateRegistrationOptions } from "@simplewebauthn/server";

export function offer() {
  return generateRegistrationOptions({
    rpName: "example",
    rpID: "example.com",
    userID: new Uint8Array(),
    userName: "a",
    supportedAlgorithmIDs: [-7, -257, COSEALG.ES256, -48],
  });
}
