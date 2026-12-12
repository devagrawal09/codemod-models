const util = require("node:util");
const request = require("request");
const call = util.promisify(request);
module.exports = async () => (await call({ url: "https://example.com/items", json: true })).body;
