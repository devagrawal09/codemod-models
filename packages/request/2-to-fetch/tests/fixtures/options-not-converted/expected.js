/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
import rp from "request-promise";
async function load(url) {
  await rp({ uri: url, json: true });
  await rp({ url: "https://example.com/items", json: true, timeout: 100 });
  await rp({ url: "https://example.com/items", json: true, resolveWithFullResponse: true });
  await rp({ url: "https://example.com/items", json: true, method: "PUT", body: {} });
  await rp({ uri: "https://example.com/items", json: true, method: "POST", body: "already JSON" });
  await rp({ uri: "https://example.com/items", json: true, method: "POST", body: ["post"], headers: { authorization: "credentials" } });
}
