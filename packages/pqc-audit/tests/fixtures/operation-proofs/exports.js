import * as crypto from "node:crypto";

export function serialize(pem) {
  const key = crypto.createPrivateKey(pem);
  return { ...key.export({ format: "jwk" }) };
}

export function lookalikes(pem, object) {
  const key = crypto.createSecretKey(pem);
  key.export();
  object.export({ format: "jwk" });
}
