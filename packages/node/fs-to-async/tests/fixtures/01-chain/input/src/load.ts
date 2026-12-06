import { readConfig } from "./config";

export function loadConfig(dir: string) {
  const config = readConfig(`${dir}/app.json`);
  return config.name;
}
