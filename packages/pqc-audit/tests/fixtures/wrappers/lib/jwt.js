import { CompactSign } from "jose";

// The repository's own wrapper over jose. `alg` is a parameter, forwarded into the header.
export async function sign(payload, key, alg, options = {}) {
  const protectedHeader = { alg, typ: options.typ };
  return new CompactSign(Buffer.from(JSON.stringify(payload)))
    .setProtectedHeader(protectedHeader)
    .sign(key);
}
