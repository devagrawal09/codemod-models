const url = require('node:url');
const read = url.parse;
let item = read('https://example.test/');
console.log(item);
