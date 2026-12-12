const url = require('url');
function fake(url) { return url.parse('/h').pathname; }
const other = require('url-parse');
console.log(url.parse('/h').pathname, other.parse('/h').pathname);
