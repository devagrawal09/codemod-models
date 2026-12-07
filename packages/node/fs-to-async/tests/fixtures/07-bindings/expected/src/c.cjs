const { statSync } = require("node:fs");

async function size(p) {
  return (await require("node:fs").promises.stat(p)).size;
}

module.exports = { size };
