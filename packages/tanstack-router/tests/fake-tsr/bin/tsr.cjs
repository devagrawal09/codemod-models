#!/usr/bin/env node
// Stands in for `tsr generate` in tests: writes the options it was given to the route tree file.
const fs = require("node:fs");
const config = fs.existsSync("tsr.config.json") ? JSON.parse(fs.readFileSync("tsr.config.json", "utf8")) : {};
const out = config.generatedRouteTree ?? "./src/routeTree.gen.ts";
fs.mkdirSync(require("node:path").dirname(out), { recursive: true });
fs.writeFileSync(out, `// ${process.argv.slice(2).join(" ")} ${JSON.stringify(config)}\n`);
