import type { KeyObject as Key, X509Certificate } from "node:crypto";
import type { TLSSocket } from "node:tls";

export function inspect(key: Key, cert: X509Certificate, socket: TLSSocket) {
  key.export({ format: "jwk" });
  cert.verify(key);
  cert.checkPrivateKey(key);
  const publicKey = cert.publicKey;
  socket.getPeerX509Certificate();
  return publicKey;
}
