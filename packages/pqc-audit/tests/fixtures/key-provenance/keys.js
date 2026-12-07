import { createPrivateKey as loadPrivate, createSecretKey, KeyObject } from "node:crypto";
import { generateKeyPair, importJWK } from "jose";

export function loadAsymmetric(choice) {
  if (choice) return loadPrivate(pem);
  return importJWK({ kty: "RSA", n: modulus, e: exponent });
}

export async function loadSymmetric(choice) {
  if (choice) return createSecretKey(bytes);
  const key = await importJWK({ kty: "oct", k: encoded });
  return key;
}

export function loadMixed(choice) {
  return choice ? loadPrivate(pem) : createSecretKey(bytes);
}

export function loadDynamic(choice) {
  if (choice) return createSecretKey(bytes);
  return keystore[dynamicSlot];
}

export function loadPartial(choice) {
  if (choice) return createSecretKey(bytes);
}

export async function pairMember() {
  const { publicKey: result } = await generateKeyPair("ES256");
  return KeyObject.from(result);
}

export function passThrough(key) { return key; }

export class Repository {
  fetch() { return this.load(); }
  load() { return loadPrivate(pem); }
}
