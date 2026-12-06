import { loadCache } from "./cache";

export async function run() {
  const text = await loadCache(".cache");
  return text.length;
}
