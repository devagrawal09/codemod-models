/* TODO(node-fetch-to-native): Check remaining node-fetch usage (streams, agents, headers, options, or escaping response) before switching to native fetch. */
const f = require('node-fetch');
export async function probe(url) { return (await f(url)).headers.get('set-cookie'); }
