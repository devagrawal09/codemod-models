import { sign as jwtSign } from "jsonwebtoken";
import { sign } from "./signing.js";
import * as signing from "./signing.js";

function makeHelpers() {
  return {
    sign(payload, key) {
      return jwtSign(payload, key, { algorithm: "ES256" });
    },
  };
}

function makeBoundHelpers() {
  return { sign: sign.bind(undefined, "PS256") };
}

class Local {
  sign(payload) {
    return payload;
  }
  bind() {
    return this.sign;
  }
}

export function app(payload, key) {
  makeHelpers().sign(payload, key);
  const { sign: detached } = makeHelpers();
  detached(payload, key);
  const bound = sign.bind(undefined, "RS256");
  bound(payload, key);
  const { sign: detachedBound } = makeBoundHelpers();
  detachedBound(payload, key);
  const fake = new Local().bind(undefined, "RS256");
  fake(payload, key);
  makeHelpers();
  makeBoundHelpers();
  const mapped = Object.fromEntries(Object.entries(signing).map(([name, fn]) => [name, fn.bind(undefined, "ES256")]));
  const { sign: mappedSign } = mapped;
  mappedSign("RS256", key);
  new Local().sign(payload);
}

const shared = { sign: sign.bind(undefined, "HS256") };
function getShared() {
  return shared;
}

export function overwrite(key) {
  getShared().sign = sign.bind(undefined, "ES256");
  getShared().sign("RS256", key);
}
