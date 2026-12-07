import * as crypto from "node:crypto";
import { calculateJwkThumbprint } from "jose";

export async function inspect(pem, issuerKey) {
  const privateKey = crypto.createPrivateKey(pem);
  const cert = new crypto.X509Certificate(pem);
  const verified = cert.verify(issuerKey);
  const jwk = { ...privateKey.export({ format: "jwk" }), alg: "ES256" };
  return { verified, kid: await calculateJwkThumbprint(jwk) };
}

export class ExternalSigningKey {
  #jwk;

  publicJwk() {
    this.#jwk ||= this.keyObject().export({ format: "jwk" });
    return this.#jwk;
  }

  keyObject() {
    throw new Error("not implemented");
  }
}

export function jwksMetadata(jwks) {
  const clone = structuredClone(jwks);
  return clone.keys.filter((jwk) => typeof jwk.kty === "string").map((jwk) => {
    const { d, p, q, dp, dq, qi, ...pub } = jwk;
    return pub;
  });
}

export function certificateThumbprint(cert) {
  const bytes = cert instanceof crypto.X509Certificate
    ? cert.raw
    : Buffer.from(cert.replace(/-----[^-]+-----|\s/g, ""), "base64");
  return crypto.hash("sha256", bytes, "base64url");
}

export function matchesCertificate(ctx, configured, cert, expected) {
  const { certificateAuthorized, certificateSubjectMatches } = configured;
  return certificateAuthorized(ctx) && certificateSubjectMatches(ctx, expected.subject)
    && certificateThumbprint(cert) === expected.thumbprint;
}
