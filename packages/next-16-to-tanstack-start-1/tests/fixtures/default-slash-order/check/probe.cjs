const assert = require('node:assert/strict');
const base = process.env.BASE_URL || 'http://127.0.0.1:4732';
(async () => {
  for (const [path, status, destination, marker] of [
    ['/grove/', 308, '/grove', null],
    ['/grove', 307, '/pond', 'redirected'],
    ['/pond', 200, null, 'passed'],
  ]) {
    const response = await fetch(new URL(path, base), {redirect: 'manual'});
    const location = response.headers.get('location');
    const actualMarker = response.headers.get('x-garden-middleware');
    console.log(JSON.stringify({path, status: response.status, location, marker: actualMarker}));
    assert.equal(response.status, status, path);
    assert.equal(location === null ? null : new URL(location, base).pathname, destination, path);
    assert.equal(actualMarker, marker, path);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
