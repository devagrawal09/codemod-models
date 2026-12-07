const fs = require("fs");

async function readB(p) {
  return fs.readFileSync(p, "utf8");
}

async function readC(p) {
  return require("fs").readFileSync(p, "utf8");
}

module.exports = { readB, readC };
