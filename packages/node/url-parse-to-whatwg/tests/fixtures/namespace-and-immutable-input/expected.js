const url = require('url');
const endpoint = 'https://EXAMPLE.test:8443/api/v1';
console.log(new url.URL(endpoint).hostname, (new url.URL(endpoint).port || null));
