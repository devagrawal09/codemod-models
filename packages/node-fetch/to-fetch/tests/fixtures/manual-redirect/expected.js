/* TODO(node-fetch-to-native): Check remaining node-fetch usage (streams, agents, headers, options, or escaping response) before switching to native fetch. */
import f from 'node-fetch';
export async function probe(url) { return (await f(url, {redirect: 'manual'})).headers.get('location'); }
