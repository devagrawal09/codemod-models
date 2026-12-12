/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
import rp from "request-promise";
async function load(rp) {
  return await rp({ uri: "https://example.com/items", json: true });
}
