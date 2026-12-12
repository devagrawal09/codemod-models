import f, { Headers } from 'node-fetch';
const headers = new Headers();
async function get(url) { return (await f(url,{headers})).json(); }
