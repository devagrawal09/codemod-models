import { readConfig } from "./config";

export async function loadConfig(dir: string) {
  const config = await readConfig(`${dir}/app.json`);
  return config.name;
}
