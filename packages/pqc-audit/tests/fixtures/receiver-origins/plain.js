import { X509Certificate as Certificate } from "node:crypto";

class Ticket {
  verify() { return true; }
}

export function verifyBoth(pem, publicKey) {
  (new Certificate(pem)).verify(publicKey);
  (new Ticket()).verify(publicKey);
}
