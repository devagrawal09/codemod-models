const httpFetch = require("node-fetch");
module.exports = (url) => httpFetch(url).then(response => response.text());
