import * as crypto from "node:crypto";
import { createPrivateKey as readPrivate, createPublicKey as readPublic } from "crypto";

export function readKeys(privatePem, publicPem, local) {
  const privateKey = readPrivate(privatePem);
  const alias = privateKey;
  readPublic(alias);
  crypto.createPublicKey(crypto.createPrivateKey(privatePem));
  readPublic(publicPem);
  const options = { key: publicPem, format: "pem" };
  crypto.createPublicKey(options);
  let mutable = readPrivate(privatePem);
  mutable = publicPem;
  readPublic(mutable);
  const lookalike = local.createPrivateKey(privatePem);
  readPublic(lookalike);
  local.createPublicKey(privateKey);
}
