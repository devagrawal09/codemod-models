import { sign } from "jsonwebtoken";

export class JwtPayload {
  constructor(public sub: string) {}
}

// Class wrapper over jsonwebtoken. The algorithm is fixed here; the key comes from the caller.
export class JWT {
  static encode(payload: JwtPayload, key: string): string {
    return sign({ ...payload }, key, { algorithm: "RS256" });
  }
}
