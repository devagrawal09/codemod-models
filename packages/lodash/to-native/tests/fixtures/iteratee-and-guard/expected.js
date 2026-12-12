import map from 'lodash/map';
import filter from 'lodash/filter';
import includes from 'lodash/includes';
const a = map([{}, {}], 'field');
const b = filter([1, 2], (n, i, xs) => xs.pop());
const c = includes([1, 2], 1, 0, 'guard');
const d = includes('abc', 'a', -1);
const e = includes('abc', /a/);
const f = includes('abc', '', 4);
