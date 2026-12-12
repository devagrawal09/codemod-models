import fetch from 'node-fetch';
export async function fetchData(url) {
  const r = await fetch(url);
  return { status: r.status, found: r.headers.has('content-type'), type: r.headers.get('Content-Type'), body: await r.json() };
}
