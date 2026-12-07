import validate, { validateBytes as bytes, catchAndContinue, catchPromise, bypass, finallyReturns, uncheckedResult } from "./validation.js";

export async function handler(input: unknown) {
  await validate(input, () => true);
  await bytes(input);
  await catchAndContinue(input);
  await catchPromise(input);
  await bypass(input);
  await finallyReturns(input);
  await uncheckedResult(input);
}

export async function failOpen(input: unknown) {
  try {
    await validate(input);
  } catch {}
  await validate(input).catch(() => {});
  void validate(input);
}
