const url = require('node:url');
const read = /* TODO(node-url-parse): Review this escaped legacy parser reference. */ url.parse;
let item = read('https://example.test/');
console.log(item);
