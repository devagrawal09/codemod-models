/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
const outer = require("request-promise");
/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
const inner = require("request-promise-native");
async function post() {
  return await outer.post("https://example.com/items", {
    json: true,
    body: { data: await inner({ uri: "https://example.com/get", json: true }) }
  });
}
