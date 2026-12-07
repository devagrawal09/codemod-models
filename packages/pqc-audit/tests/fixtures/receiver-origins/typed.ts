import type { X509Certificate as Certificate } from "node:crypto";
type Verifier = Certificate;
type Alias = Verifier;
class Ticket {
  sign() { return "stamp"; }
  verify() { return true; }
}
type Local = Ticket;

export function typed(cert: Alias, ticket: Local, key: unknown) {
  cert.verify(key);
  ticket.verify();
}

declare function getVerifier(): Promise<Alias>;
export async function fromFactory(key: unknown) {
  const verifier = await getVerifier();
  verifier.verify(key);
  const ticket = new Ticket();
  ticket.sign();
}
