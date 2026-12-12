import map from 'lodash/map';
import find from 'lodash/find';
import keys from 'lodash/keys';
const a = map(items, n => n);
const b = map([1,, 3], n => n);
const c = find([...items], n => n);
const d = keys(null);
const e = keys({length: 3, 0: 'x'});
