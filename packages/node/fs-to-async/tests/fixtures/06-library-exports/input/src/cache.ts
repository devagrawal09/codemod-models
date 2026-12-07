import { readFileSync } from "node:fs";

export function loadCache(p: string) {
  return readFileSync(p, "utf8");
}
