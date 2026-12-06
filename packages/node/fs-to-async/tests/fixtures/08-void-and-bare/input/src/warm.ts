import { readFileSync } from "node:fs";

export async function warm(p: string) {
  readFileSync(p);
}

export function touch(p: string) {
  void readFileSync(p);
}
