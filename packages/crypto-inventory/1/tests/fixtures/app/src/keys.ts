import { createHash, generateKeyPairSync, sign } from "node:crypto";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 3072 });

export function signWith(data: Buffer, key: Parameters<typeof sign>[2]) {
  return sign(null, data, key);
}

export const signed = sign("sha256", Buffer.from("x"), privateKey);
export const digest = createHash("sha256").update("x").digest("hex");

function signToken(value: string) {
  return value;
}

export const token = signToken("a");
export const header = { alg: "ES256" };
