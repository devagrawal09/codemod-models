const { URL: CodemodURL } = require('url');
const { parse } = require('url');
console.log(/* TODO(node-url-parse): Check legacy object/query consumers and field semantics before migrating. */ parse('http://example.test:80/a').host);
console.log(new CodemodURL('http://example.test:80/a').hostname);
console.log(/* TODO(node-url-parse): Verify absolute URL or base and normalization before using new URL(). */ parse('/a/../b').pathname);
console.log(/* TODO(node-url-parse): Review legacy query/host parsing options. */ parse('//example.test/a', false, true).pathname);
console.log(/* TODO(node-url-parse): Verify absolute URL or base and normalization before using new URL(). */ parse('https://user:password@example.test/a').pathname);
