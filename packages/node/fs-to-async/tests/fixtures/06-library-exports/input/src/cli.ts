import { loadCache } from "./cache";

export async function run() {
  const text = loadCache(".cache");
  return text.length;
}
