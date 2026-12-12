const has = require('lodash.includes');
const nan = has([0, NaN], NaN, -1);
const text = has('abc', 'b', 1);
