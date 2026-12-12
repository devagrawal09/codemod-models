/* TODO(node-fetch-to-native): Check remaining node-fetch usage (streams, agents, headers, options, or escaping response) before switching to native fetch. */
const f = require('node-fetch');
async function get(url, o) { return await f(url, o); }
