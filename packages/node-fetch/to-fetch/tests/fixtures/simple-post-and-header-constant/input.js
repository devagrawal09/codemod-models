const f = require('node-fetch').default;
const init = {method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"x":1}'};
async function get() {
  return (await f('https://example.test/post', init)).json();
}
