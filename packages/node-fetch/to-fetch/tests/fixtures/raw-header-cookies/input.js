import f from 'node-fetch';
async function get(url) { const res = await f(url); return [res.headers.raw(), res.headers.get('Set-Cookie')]; }
