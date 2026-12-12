/* TODO(node-fetch-to-native): Check remaining node-fetch usage (streams, agents, headers, options, or escaping response) before switching to native fetch. */
const f = require('node-fetch');
const a = url => f(url).then(r => r.json());
const b = url => f(url).then(res => res.buffer());
