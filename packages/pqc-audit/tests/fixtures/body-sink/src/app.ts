import { JWT, signForAudit } from "./jwt";

export function issue(user: string): string {
  return JWT.encode({ sub: user });
}

// A second wrapper with no forwarded algorithm: report its caller, not this line.
function audit(user: string): void {
  signForAudit({ alg: "ES256" }, { sub: user });
}

audit("sample");
issue("sample");
signForAudit({}, { sub: "sample" });
