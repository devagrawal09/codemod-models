import { loadConfig } from "./load";

const name = loadConfig(process.cwd());
console.log(name);
