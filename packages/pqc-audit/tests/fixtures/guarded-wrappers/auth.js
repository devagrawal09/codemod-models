import { compactVerify } from "jose";
import { createPublicKey, createSecretKey } from "node:crypto";

export function check(token, key, options) {
  return compactVerify(token, key, options);
}

function authorize(token, key, options) {
  if (!token) return false;
  try {
    inspectClaims(token);
    const verified = check(token, key, options); // inner
    replayCheck(verified);
    return verified;
  } catch {
    return false;
  }
}

const secret = createSecretKey(secretBytes);
const publicKey = createPublicKey(publicBytes);
authorize(input, secret); // safe neighbor
authorize(input, publicKey); // public outer
authorize(input, { kty: "oct", k: opaque }); // oct
authorize(input, { kty: "RSA", n: opaque }); // public JWK
authorize(input, choice ? secret : publicKey); // mixed key
authorize(input, opaqueKey); // unknown key
authorize(input, opaqueKey, { algorithms: ["HS256", "RS256"] }); // mixed algorithms
authorize(input, opaqueKey, { algorithms: ["HS256", opaqueAlgorithm] }); // dynamic allow-list
register(authorize); // not invocation

function byAlgorithm(token, selector, other, key) {
  if (selector.startsWith("HS")) {
    check(token, key, { algorithms: [selector] }); // proven family
    check(token, key, { algorithms: [other] }); // different input
  }
  if (/^HS/.test(selector)) return;
  check(token, key, { algorithms: [selector] }); // outside HS
}

function byKind(token, key) {
  if (key.kty === "oct") {
    check(token, key); // proven JWK kind
  }
  if (key.kty !== "oct") return;
  check(token, key); // dominating exit
}

function payloadOnly(token) {
  inspectClaims(token);
  check(token, opaqueKey); // payload inner
}
payloadOnly(input); // generic payload is not a forwarded crypto input
function createsSecretKey(bytes) { return bytes; }
authorize(input, createsSecretKey(secretBytes)); // unmodeled maker

const localJwk = { kty: "oct", k: opaque };
authorize(input, localJwk); // local symmetric JWK
const mutated = { kty: "oct" };
mutated.kty = remoteKind;
authorize(input, mutated); // changed key kind is unknown
function overwritten(token, key) {
  key = opaqueKey;
  check(token, key); // not the original parameter
}
overwritten(input, publicKey); // not eligible to lift
