import type * as crypto from "node:crypto";
import type { X509Certificate, Sign, Verify, KeyObject } from "node:crypto";
import type NodeRSA from "node-rsa";

class OwnCertificate {
  verify(_key: unknown) { return true; }
  export(_options: unknown) { return {}; }
}

interface Keys {
  readonly certificate: crypto.X509Certificate;
  readonly local: OwnCertificate;
}
export function field(keys: Keys, key: KeyObject) {
  keys.certificate.verify(key);
  keys.local.verify(key);
}

export class Holder {
  private certificate!: X509Certificate;
  private local!: OwnCertificate;
  run(key: KeyObject) {
    this.certificate.verify(key);
    this.local.verify(key);
  }
  certificateForRequest(): X509Certificate { return this.certificate; }
  localForRequest(): OwnCertificate { return this.local; }
  checkResult(key: KeyObject) {
    this.certificateForRequest().verify(key);
    this.localForRequest().verify(key);
  }
}

export function constrained<C extends X509Certificate, L extends OwnCertificate>(cert: C, local: L, key: KeyObject) {
  cert.verify(key);
  local.verify(key);
}

export function signAndVerify(signer: Sign, verifier: Verify, key: KeyObject, signature: Uint8Array) {
  signer.sign(key);
  verifier.verify(key, signature);
}

export function indeterminate(cert: X509Certificate | OwnCertificate, list: Array<X509Certificate>, key: KeyObject) {
  cert.verify(key);
  // @ts-expect-error A type argument is not a receiver type.
  list.verify(key);
}

class OwnRSA {
  encrypt(_plaintext: Uint8Array) { return new Uint8Array(); }
}
export function encrypt(holder: { key: NodeRSA; local: OwnRSA }, message: Uint8Array) {
  holder.key.encrypt(message);
  holder.local.encrypt(message);
}
export function sameLine(cert: X509Certificate, own: OwnCertificate, unknown: any, key: KeyObject) {
  cert.verify(key); own.verify(key); unknown.verify(key);
}
