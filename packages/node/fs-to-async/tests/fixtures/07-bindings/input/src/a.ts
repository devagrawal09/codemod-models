import { readFileSync as rfs } from "node:fs";

export async function readA(p: string) {
  return rfs(p, "utf8").trim();
}
