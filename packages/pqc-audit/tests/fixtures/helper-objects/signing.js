import { sign as jwtSign } from "jsonwebtoken";

export function sign(algorithm, payload, key) {
  return jwtSign(payload, key, { algorithm });
}
