const url = require('url');
const value = url.parse('/a?topic=one+two#section', true);
console.log(value.pathname, value.query.topic, value.query["missing"], value.hash);
