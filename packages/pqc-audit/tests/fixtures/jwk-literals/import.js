import { createPublicKey } from "node:crypto";
export const publicKey = createPublicKey({ key: { kty: "RSA", n: "AcE", e: "AQAB" }, format: "jwk" });
