import fs from "node:fs";
import path from "node:path";

export async function ensureDir(dir: string): Promise<string> {
  await fs.promises.mkdir(dir, { recursive: true });
  return dir;
}

async function readMaybe(file: string): Promise<string | null> {
  return fs.existsSync(file) ? await fs.promises.readFile(file, "utf8") : null;
}

export async function readConfig(dir: string): Promise<string | null> {
  return await readMaybe(path.join(await ensureDir(dir), "config.json"));
}

export async function listAll(dir: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (d: string): Promise<void> => {
    for (const name of await fs.promises.readdir(d)) out.push(path.join(d, name));
  };
  await walk(dir);
  return out;
}

const isJson = (file: string): file is `${string}.json` => fs.statSync(file).isFile() && file.endsWith(".json");

type Reader = (file: string) => string;
const readTyped: Reader = (file) => fs.readFileSync(file, "utf8");

await readConfig("cfg");
await listAll("src");
isJson("a.json");
readTyped("b.txt");
