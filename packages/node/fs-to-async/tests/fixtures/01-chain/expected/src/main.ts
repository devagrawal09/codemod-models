import { loadConfig } from "./load";

const name = await loadConfig(process.cwd());
console.log(name);
