const url = require('url');
const q = /* TODO(node-url-parse): Check legacy object/query consumers and field semantics before migrating. */ url.parse('https://example.test/?x=1&x=2', true).query.x;
const parsed = /* TODO(node-url-parse): Check legacy object/query consumers and field semantics before migrating. */ url.parse('https://example.test/');
module.exports = [q, parsed];
