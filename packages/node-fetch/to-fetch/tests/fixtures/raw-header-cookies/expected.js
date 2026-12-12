/* TODO(node-fetch-to-native): Check remaining node-fetch usage (streams, agents, headers, options, or escaping response) before switching to native fetch. */
import f from 'node-fetch';
async function get(url) { const res = await f(url); return [res.headers.raw(), res.headers.get('Set-Cookie')]; }
