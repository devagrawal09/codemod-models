import { readFileSync } from "node:fs";

export function readConfig(path: string) {
  return JSON.parse(readFileSync(path, "utf8"));
}
