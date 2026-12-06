import { readFile } from "node:fs/promises";

export async function readConfig(path: string) {
  return JSON.parse(await readFile(path, "utf8"));
}
