/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
const request = require("request");
request("https://example.com/", { json: true }, (err, _response, body) => {
  if (err?.code === "ETIMEDOUT") return retry();
  consume(body);
});
const stream = request("https://example.com/", { json: true }, (err, _response, body) => {
  if (err) return fail(err);
  consume(body);
});
stream.on("error", fail);
