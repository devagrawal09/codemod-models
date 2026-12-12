
module.exports = (url) => globalThis.fetch(url).then(response => response.text());
