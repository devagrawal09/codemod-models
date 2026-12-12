const { parse } = require('url');
console.log(parse('http://example.test:80/a').host);
console.log(parse('http://example.test:80/a').hostname);
console.log(parse('/a/../b').pathname);
console.log(parse('//example.test/a', false, true).pathname);
console.log(parse('https://user:password@example.test/a').pathname);
