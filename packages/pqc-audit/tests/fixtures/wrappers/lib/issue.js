import { sign } from "./jwt.js";

// One more wrapper. Call sites of this are findings; a third wrapper is not followed.
export function issue(payload, key, alg) {
  return sign(payload, key, alg);
}
