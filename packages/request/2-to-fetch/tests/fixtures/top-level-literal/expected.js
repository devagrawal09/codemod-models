

async function list() {
  return await globalThis.fetch("https://example.com/items", { method: "GET", headers: { "accept": "application/json", "user-agent": "sample" } }).then(async response => {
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
}
module.exports = list;
