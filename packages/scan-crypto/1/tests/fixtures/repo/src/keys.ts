import { generateKeyPairSync } from "node:crypto";
export const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
export const alg = "ES256";
export const hash = "sha256";
