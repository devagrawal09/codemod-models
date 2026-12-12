/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
const rp = require("request-promise");
async function load(opts) {
  const first = await globalThis.fetch("https://example.com/items", { method: "GET", headers: { "accept": "application/json" } }).then(async response => {
      const text = await response.text();
      let data;
      if (text.length) {
        try { data = globalThis.JSON.parse(text); } catch { data = text; }
      }
      if (!response.ok) {
        throw globalThis.Object.assign(new globalThis.Error(`HTTP ${response.status}`), {
          statusCode: response.status,
          error: data,
        });
      }
      return data;
    });
  const second = await rp(opts);
  return [first, second];
}
