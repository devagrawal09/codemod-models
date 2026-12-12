import rp from "request-promise";
async function load() {
  try {
    return await rp({ uri: "https://example.com/items", json: true });
  } catch (e) {
    if (e.name === "StatusCodeError") return e.response.body;
    throw e;
  }
}
