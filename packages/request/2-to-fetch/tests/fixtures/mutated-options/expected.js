/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
const rp = require("request-promise");
const options = { uri: "https://example.com/items", json: true };
options.timeout = 100;
async function list() { return await rp(options); }
