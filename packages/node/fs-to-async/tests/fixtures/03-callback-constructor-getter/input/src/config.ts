import { readFileSync } from "node:fs";

export function loadAll(paths: string[]) {
  const out: string[] = [];
  paths.forEach((p) => {
    out.push(readFileSync(p, "utf8"));
  });
  return out;
}

export class Config {
  text: string;
  constructor(path: string) {
    this.text = readFileSync(path, "utf8");
  }
  get raw() {
    return readFileSync("config.json", "utf8");
  }
}
