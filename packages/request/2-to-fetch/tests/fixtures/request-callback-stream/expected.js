/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
const request = require("request");
request("https://example.com/items", { json: true }, (err, response, body) => console.log(err, response.statusCode, body));
request.get("https://example.com/items").pipe(process.stdout);
