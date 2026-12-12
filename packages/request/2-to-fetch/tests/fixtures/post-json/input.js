import rp from "request-promise-native";
export async function post(id) {
  return await rp.post("https://example.com/items", {
    json: true, headers: { "X-Demo": "test" }, body: { id }
  });
}
