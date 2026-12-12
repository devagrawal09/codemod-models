import { parse } from 'node:url';
function use(require) {
  console.log(require('url').parse('/ok').pathname);
}
console.log(/* TODO(node-url-parse): Review optional, typed, or commented legacy call. */ parse?.('/ok')?.pathname);
