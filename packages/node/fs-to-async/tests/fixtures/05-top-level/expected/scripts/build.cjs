const fs = require("fs");

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
module.exports = pkg;
