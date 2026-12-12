import { parse } from 'node:url';
export const escaped = parse('https://example.test/');
const changed = parse('https://example.test/a');
changed.pathname = '/b';
console.log(escaped.pathname, changed.pathname);
