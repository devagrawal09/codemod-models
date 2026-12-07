import { readFile } from "node:fs/promises";

export async function readA(p: string) {
  return (await readFile(p, "utf8")).trim();
}
