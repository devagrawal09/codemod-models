const util = require("node:util");
/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
const request = require("request");
const call = util.promisify(request);
module.exports = async () => await call({ url: "https://example.com/items", json: true });
