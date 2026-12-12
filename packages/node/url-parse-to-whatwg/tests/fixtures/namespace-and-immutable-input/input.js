const url = require('url');
const endpoint = 'https://EXAMPLE.test:8443/api/v1';
console.log(url.parse(endpoint).hostname, url.parse(endpoint).port);
