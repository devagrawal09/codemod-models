import { readFileSync } from "node:fs";
import { sign } from "jsonwebtoken";

function readPrivateKey(): string {
  return readFileSync("keys/private.pem", "utf8");
}

// The key is read in the body, not passed in. Call sites of encode are the findings.
export class JWT {
  static encode(payload: { sub: string }): string {
    const key = readPrivateKey();
    return sign(payload, key, { algorithm: "RS256" });
  }
}

export function issueHere(user: string): string {
  return JWT.encode({ sub: user });
}

// A direct library call, key passed in. Still a finding, not a wrapper call site.
export function direct(payload: { sub: string }, key: string): string {
  return sign(payload, key, { algorithm: "RS256" });
}

// Nothing returns from this wrapper, but the header argument reaches the signer.
export function signForAudit(header: { alg?: string }, payload: { sub: string }): void {
  sign(payload, readPrivateKey(), { algorithm: "RS256", header });
}
