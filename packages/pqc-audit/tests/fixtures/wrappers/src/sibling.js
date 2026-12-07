import { calculateJwkThumbprint } from "jose";

// The library call. A parameter reaches it, so this function is a wrapper.
export function checkBinding(ctx) {
  return calculateJwkThumbprint(ctx.jwk);
}

// Destructured names are not this function. The thumbprint finding must not land on them.
export async function handler(helpers, ctx) {
  const { validateDpop, certificateAuthorized } = helpers;
  await validateDpop(ctx);
  await certificateAuthorized(ctx);
  return checkBinding(ctx);
}

export function run(helpers, ctx) {
  return handler(helpers, ctx);
}

// No caller outside a wrapper: the finding stays on checkBinding, not on the sibling.
export async function localOnly(helpers, ctx) {
  const { validateDpop } = helpers;
  await validateDpop(ctx);
  return checkBinding(ctx);
}
