const { parse: readUrl, format } = require('node:url');
const CodemodURL = 'occupied';
const { hostname, pathname: route } = readUrl('https://example.test/page');
console.log(hostname, route, format({ pathname: route }), CodemodURL);
