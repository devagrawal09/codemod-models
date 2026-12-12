const f = require('isomorphic-fetch');
export async function get(url) { return (await f(url)).text(); }
