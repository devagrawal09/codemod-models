const f = require('node-fetch');
const a = url => f(url).then(r => r.json());
const b = url => f(url).then(res => res.buffer());
