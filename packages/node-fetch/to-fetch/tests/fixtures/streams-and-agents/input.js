const fetch = require('node-fetch');
async function download(url, agent) { (await fetch(url, {agent})).body.pipe(process.stdout); }
