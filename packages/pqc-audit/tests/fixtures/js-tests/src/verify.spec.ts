import { verify } from "jsonwebtoken";

export function check(token: string, key: string) {
  return verify(token, key, { algorithms: ["RS256"] });
}
