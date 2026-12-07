export class Ticket {
  sign(data: Buffer): Buffer {
    return data;
  }
}

export class Box {
  encrypt(data: Buffer): Buffer {
    return data;
  }
}

export function run(key: Ticket, data: Buffer): Buffer {
  return key.sign(data);
}

export function hide(x: Box, data: Buffer): Buffer {
  return x.encrypt(data);
}

export function minted(): Buffer {
  const key = new Ticket();
  return key.sign(Buffer.from("x"));
}

export interface Signer {
  sign(data: Buffer): Buffer;
}

export function viaInterface(key: Signer, data: Buffer): Buffer {
  return key.sign(data);
}

export class X509Certificate {
  publicKey = "not a key";
  export() { return this.publicKey; }
  verify() { return true; }
  checkPrivateKey() { return true; }
  getPeerX509Certificate() { return this; }
}

export function inspect(cert: X509Certificate) {
  cert.export();
  cert.verify();
  cert.checkPrivateKey();
  cert.getPeerX509Certificate();
  return cert.publicKey;
}
