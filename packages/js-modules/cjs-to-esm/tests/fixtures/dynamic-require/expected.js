const foo = require('node:path');
const load = (id) => require(id);
exports.load = load;
