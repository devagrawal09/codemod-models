import jwt from "jsonwebtoken";

export function onlyInTest(key) {
  return jwt.sign({}, key, { algorithm: "RS256" });
}

export function shared(key) {
  return jwt.sign({}, key, { algorithm: "ES256" });
}
