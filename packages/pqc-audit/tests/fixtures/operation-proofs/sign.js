import { CompactSign } from "jose";

export function sign(message, key, alg, options = {}) {
  const header = { alg, ...options.fields };
  return new CompactSign(message).setProtectedHeader(header).sign(key);
}

export function examples(message, key, unknown) {
  sign(message, key, "HS256", { expiry: 120 });
  sign(message, key, "HS256", { fields: { alg: "ES256" } });
  sign(message, key, "HS256", unknown);
  sign(message, key, "ES256", { fields: { alg: "HS256" } });
  sign(message, key, "RS256");
  sign(message, key, "HS256", { fields: {} });
  const options = { fields: { alg: "HS256" }, ...{ fields: {} } };
  sign(message, key, "ES256", options);
}

function withMutation(message, key, alg, options) {
  Object.assign(options, { fields: { alg: "ES256" } });
  return new CompactSign(message).setProtectedHeader({ alg, ...options.fields }).sign(key);
}

export function callMutation(message, key) {
  return withMutation(message, key, "HS256", {});
}
