import f from 'node-fetch';
export async function probe(url) { return (await f(url, {redirect: 'manual'})).headers.get('location'); }
