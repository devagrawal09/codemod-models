const url = require('url');
const q = url.parse('https://example.test/?x=1&x=2', true).query.x;
const parsed = url.parse('https://example.test/');
module.exports = [q, parsed];
