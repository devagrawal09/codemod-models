const rp = require("request-promise");
const options = {
  method: "GET",
  uri: "https://example.com/items",
  headers: { Accept: "application/json", "User-Agent": "sample" },
  json: true
};
async function list() {
  return await rp(options);
}
module.exports = list;
