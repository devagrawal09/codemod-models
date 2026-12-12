const { URL: CodemodURL2, format } = require('node:url');
const CodemodURL = 'occupied';
const { hostname, pathname: route } = new CodemodURL2('https://example.test/page');
console.log(hostname, route, format({ pathname: route }), CodemodURL);
