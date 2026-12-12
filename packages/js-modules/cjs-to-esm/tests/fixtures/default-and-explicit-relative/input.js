const read = require("./read.cjs");
const normalize = (value) => read(value).trim();
module.exports = normalize;
