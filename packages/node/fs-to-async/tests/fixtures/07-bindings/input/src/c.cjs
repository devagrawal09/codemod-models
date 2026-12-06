const { statSync } = require("node:fs");

async function size(p) {
  return statSync(p).size;
}

module.exports = { size };
