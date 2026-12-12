/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
const rp = require("request-promise");
rp("https://example.com/items").then(console.log);
