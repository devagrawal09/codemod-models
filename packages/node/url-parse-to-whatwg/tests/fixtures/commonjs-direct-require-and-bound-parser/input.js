const parseUrl = require('url').parse, label = 'url';
console.log(parseUrl('http://127.0.0.1:3000/a').host);
console.log(require('node:url').parse('https://example.test/').protocol, label);
