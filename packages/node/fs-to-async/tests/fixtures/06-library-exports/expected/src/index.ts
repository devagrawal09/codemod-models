import { readFileSync } from "node:fs";

export function readManifest(dir: string) {
  return JSON.parse(readText(`${dir}/manifest.json`));
}

function readText(p: string) {
  return readFileSync(p, "utf8");
}
