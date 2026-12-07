import { JWT } from "./jwt";

export function issue(user: string): string {
  return JWT.encode({ sub: user });
}
