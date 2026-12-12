
const init = {method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"x":1}'};
async function get() {
  return (await globalThis.fetch('https://example.test/post', init)).json();
}
