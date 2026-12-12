const rp = require("request-promise");
module.exports = async () => await rp({ uri: "https://example.com/items", json: true });
