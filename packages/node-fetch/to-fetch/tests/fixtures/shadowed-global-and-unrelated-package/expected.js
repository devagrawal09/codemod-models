/* TODO(node-fetch-to-native): Check remaining node-fetch usage (streams, agents, headers, options, or escaping response) before switching to native fetch. */
import f from 'node-fetch';
const globalThis = {};
const get = url => f(url).then(res => res.text());
const other = require('isomorphic-fetch');
