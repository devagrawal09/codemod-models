const request = require("request");
function lookup(accept, reject) {
  request.post("http://127.0.0.1:37431/post", { json: true, body: { x: 1 } }, (err, _response, body) => {
    if (err) return reject(err);
    accept(body);
  });
}
module.exports = lookup;
