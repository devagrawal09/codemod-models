import { compactVerify } from "jose";
import { createPrivateKey, createSecretKey } from "node:crypto";

const resolve = (key: unknown) => key;

function verify(token: string, key: unknown) {
  return compactVerify(token, resolve(key));
}

function authorize(token: string, key: unknown) {
  if (!token) return false;
  const result = verify(token, key);
  validateClaims(result);
  return result;
}

authorize(token, createPrivateKey(pem));
authorize(token, createSecretKey(bytes));
authorize(token, externalLookup());
