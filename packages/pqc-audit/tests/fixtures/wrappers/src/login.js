import { sign } from "../lib/jwt.js";
import { issue } from "../lib/issue.js";

export function login(payload, key) {
  return sign(payload, key, "RS256");
}

export function logout(payload, key) {
  return issue(payload, key, "ES256");
}
