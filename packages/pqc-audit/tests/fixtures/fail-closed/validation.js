import { verifyToken, requireSignature, ignoreBoolean } from "./verify.js";

export default async function validate(input, select = () => true) {
  try {
    await verifyToken(input);
  } catch (cause) {
    throw new Error("validation failed", { cause });
  }
  await input.onValid(select);
}

export async function validateBytes(input) {
  await requireSignature(input);
  await input.onValid();
}

export async function catchAndContinue(input) {
  try {
    await verifyToken(input);
  } catch {}
}

export async function catchPromise(input) {
  await verifyToken(input).catch(() => {});
}

export async function bypass(input) {
  if (!input.required) return;
  await verifyToken(input);
}

export async function finallyReturns(input) {
  try {
    await verifyToken(input);
  } finally {
    return;
  }
}

export async function uncheckedResult(input) {
  await ignoreBoolean(input);
  await input.onValid();
}
