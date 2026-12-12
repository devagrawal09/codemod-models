import { parse } from 'node:url';
function use(require) {
  console.log(require('url').parse('/ok').pathname);
}
console.log(parse?.('/ok')?.pathname);
