import { sign } from "jsonwebtoken";

export function issue(payload, key) {
  return sign(payload, key, { algorithm: "ES384" });
}
