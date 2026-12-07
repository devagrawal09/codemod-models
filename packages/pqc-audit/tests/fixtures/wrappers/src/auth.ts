import { JWT, JwtPayload } from "./jwt";

export function session(user: string, key: string) {
  return JWT.encode(new JwtPayload(user), key);
}
