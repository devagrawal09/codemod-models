import jwt from "jsonwebtoken";

export function issue(key, algorithm) {
  return jwt.sign({}, key, { algorithm });
}
