/* TODO(node-fetch-to-native): Check remaining node-fetch usage (streams, agents, headers, options, or escaping response) before switching to native fetch. */
import f, { Headers } from 'node-fetch';
const headers = new Headers();
async function get(url) { return (await f(url,{headers})).json(); }
