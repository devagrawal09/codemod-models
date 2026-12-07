import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";

export async function warm(p: string) {
  await readFile(p);
}

export function touch(p: string) {
  void readFileSync(p);
}
