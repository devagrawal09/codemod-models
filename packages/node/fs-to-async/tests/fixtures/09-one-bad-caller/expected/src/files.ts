import { readFileSync } from "node:fs";

function readText(p: string) {
  return readFileSync(p, "utf8");
}

function readOne(p: string) {
  return readText(p).length;
}

export function readAll(paths: string[]) {
  return paths.map((p) => readText(p));
}

readOne("a.txt");
readAll(["b.txt"]);
