const fs = require("fs");
if (process.env.FEATURE) require("./feature.cjs");
exports.fs = fs;
