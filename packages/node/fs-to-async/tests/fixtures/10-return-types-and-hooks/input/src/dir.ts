import fs from "node:fs";
import path from "node:path";

export function ensureDir(dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function readMaybe(file: string): string | null {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}

export async function readConfig(dir: string): Promise<string | null> {
  return readMaybe(path.join(ensureDir(dir), "config.json"));
}

export function listAll(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const name of fs.readdirSync(d)) out.push(path.join(d, name));
  };
  walk(dir);
  return out;
}

const isJson = (file: string): file is `${string}.json` => fs.statSync(file).isFile() && file.endsWith(".json");

type Reader = (file: string) => string;
const readTyped: Reader = (file) => fs.readFileSync(file, "utf8");

await readConfig("cfg");
listAll("src");
isJson("a.json");
readTyped("b.txt");
