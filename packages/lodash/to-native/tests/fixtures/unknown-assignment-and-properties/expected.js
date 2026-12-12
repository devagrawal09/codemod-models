import assign from 'lodash/assign';
import values from 'lodash/values';
const a = assign(target, {x: 1});
const b = assign({}, {__proto__: null});
const c = assign({}, {[Symbol()]: 2});
const d = values({get a() { return 1; }});
