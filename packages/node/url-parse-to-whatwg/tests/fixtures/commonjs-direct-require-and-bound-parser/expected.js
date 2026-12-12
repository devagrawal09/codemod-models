const CodemodURL = require('url').URL, label = 'url';
console.log(new CodemodURL('http://127.0.0.1:3000/a').host);
console.log(new (require('node:url').URL)('https://example.test/').protocol, label);
