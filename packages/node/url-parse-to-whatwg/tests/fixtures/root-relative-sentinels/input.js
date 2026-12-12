const { parse } = require('url');
console.log(parse('/p?').search, parse('/p#').hash, parse('/p').hash);
console.log(parse('/p?').query, parse('/p').query);
console.log(parse('/p?').path);
