const fs = require("fs");

async function readB(p) {
  return await fs.promises.readFile(p, "utf8");
}

async function readC(p) {
  return await require("fs").promises.readFile(p, "utf8");
}

module.exports = { readB, readC };
