/* TODO(node-fetch-to-native): Check remaining node-fetch usage (streams, agents, headers, options, or escaping response) before switching to native fetch. */
const f = require('node-fetch');
async function read(url) { const res = await f(url); return res.text(); }
function unrelated(res) { return res.body; }
