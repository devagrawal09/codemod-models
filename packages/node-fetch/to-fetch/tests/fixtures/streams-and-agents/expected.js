/* TODO(node-fetch-to-native): Check remaining node-fetch usage (streams, agents, headers, options, or escaping response) before switching to native fetch. */
const fetch = require('node-fetch');
async function download(url, agent) { (await fetch(url, {agent})).body.pipe(process.stdout); }
