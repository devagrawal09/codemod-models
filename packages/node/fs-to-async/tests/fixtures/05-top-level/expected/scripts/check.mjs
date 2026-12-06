import { readFile } from "fs/promises";

const pkg = JSON.parse(await readFile("package.json", "utf8"));
console.log(pkg.name);
