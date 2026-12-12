import merge from 'lodash/assign';
import keys from 'lodash/keys';
import values from 'lodash/values';
const merged = merge({a: 1}, {a: 2}, {b: 3});
const names = keys({a: 1, 3: 2});
const vals = values({two: 2, one: 1});
