import { compactVerify } from "jose";
import { verify as verifyBytes } from "node:crypto";

export async function verifyToken(input) {
  let result;
  try {
    for (const key of input.keys) {
      try {
        result = await compactVerify(input.token, key);
        break;
      } catch {}
    }
    if (!result) throw new Error("no valid signature");
  } catch (error) {
    if (!input.reload) throw error;
    return verifyToken(await input.reload());
  }
}

export async function requireSignature(input) {
  if (!await verifyBytes(null, input.message, input.key, input.signature)) throw new Error("invalid");
}

export async function ignoreBoolean(input) {
  await verifyBytes(null, input.message, input.key, input.signature);
}
