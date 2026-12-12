import map from 'lodash/map';
import has from 'lodash.includes';
import flatten from 'lodash/flatten';
const x = map([1,2], n => n);
function custom(map) { return map([1,2], n => n); }
const checker = has.bind(null, [1, 2]);
const y = flatten([[1]]);
