const rp = require("request-promise");
module.exports = {
  get: async () => await rp({ uri: "http://127.0.0.1:37431/redirect", json: true }),
  error: async () => await rp({ uri: "http://127.0.0.1:37431/error", json: true }),
  empty: async () => await rp({ uri: "http://127.0.0.1:37431/empty", json: true }),
  text: async () => await rp({ uri: "http://127.0.0.1:37431/text", json: true }),
  post: async () => await rp.post("http://127.0.0.1:37431/post", { json: true, body: { x: 1 } }),
  postRedirect: async () => await rp.post("http://127.0.0.1:37431/postRedirect", { json: true, body: { x: 1 } })
};
