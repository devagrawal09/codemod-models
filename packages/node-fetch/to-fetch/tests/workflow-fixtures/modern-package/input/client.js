const f = require('node-fetch');
module.exports = url => f(url).then(r => r.json());
