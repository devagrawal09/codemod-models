import { parse } from 'node:url';
export const escaped = /* TODO(node-url-parse): Check legacy object/query consumers and field semantics before migrating. */ parse('https://example.test/');
const changed = /* TODO(node-url-parse): Check legacy object/query consumers and field semantics before migrating. */ parse('https://example.test/a');
changed.pathname = '/b';
console.log(escaped.pathname, changed.pathname);
