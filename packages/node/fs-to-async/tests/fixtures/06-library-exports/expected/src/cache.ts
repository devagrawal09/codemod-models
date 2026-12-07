import { readFile } from "node:fs/promises";

export async function loadCache(p: string) {
  return await readFile(p, "utf8");
}
