
export async function post(inputs: { ids: number[] }): Promise<{ ok: boolean }> {
  return await globalThis.fetch("https://example.com/items", { method: "POST", headers: { "accept": "application/json", "content-type": "application/json" }, body: globalThis.JSON.stringify({ ids: inputs.ids }), redirect: "manual" }).then(async response => {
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
