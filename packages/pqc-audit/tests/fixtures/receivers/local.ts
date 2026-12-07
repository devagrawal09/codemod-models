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
