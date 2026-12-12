const f = require('node-fetch');
async function read(url) { const res = await f(url); return res.text(); }
function unrelated(res) { return res.body; }
