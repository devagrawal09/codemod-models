const outer = require("request-promise");
const inner = require("request-promise-native");
async function post() {
  return await outer.post("https://example.com/items", {
    json: true,
    body: { data: await inner({ uri: "https://example.com/get", json: true }) }
  });
}
