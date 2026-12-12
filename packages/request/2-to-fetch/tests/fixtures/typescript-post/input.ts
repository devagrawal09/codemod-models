import rp from "request-promise";
export async function post(inputs: { ids: number[] }): Promise<{ ok: boolean }> {
  return await rp({ url: "https://example.com/items", json: true, method: "POST", body: { ids: inputs.ids } });
}
