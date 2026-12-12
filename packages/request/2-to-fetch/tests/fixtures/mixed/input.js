const rp = require("request-promise");
async function load(opts) {
  const first = await rp.get("https://example.com/items", { json: true });
  const second = await rp(opts);
  return [first, second];
}
