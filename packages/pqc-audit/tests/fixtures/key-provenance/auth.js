import { compactVerify } from "jose";
import { createSecretKey } from "node:crypto";
import { loadAsymmetric, loadSymmetric, loadMixed, loadDynamic, loadPartial, pairMember, passThrough, Repository } from "./keys.js";

function verify(token, key) {
  return compactVerify(token, key);
}

function authorize(token, key) {
  if (!token) return false;
  const result = verify(token, key);
  validateClaims(result);
  return result;
}

authorize(token, loadAsymmetric(flag)); // asymmetric, exact family not shared
authorize(token, await loadSymmetric(flag)); // proven symmetric
authorize(token, loadMixed(flag)); // unknown: mixed origins
authorize(token, loadDynamic(flag)); // unknown: unresolved path
authorize(token, loadPartial(flag)); // unknown: implicit undefined
authorize(token, await pairMember()); // asymmetric with curve
authorize(token, passThrough(createSecretKey(bytes))); // symmetric at this call only
authorize(token, passThrough(remoteKey)); // unknown at this call
const store = new Repository();
authorize(token, store.fetch()); // exact method resolution
const config = { get key() { return loadAsymmetric(flag); } };
authorize(token, config.key); // own getter
authorize(token, passThrough(() => createSecretKey(bytes))); // function value, not executed
