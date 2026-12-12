import * as raw from 'node:url';
import legacy, { parse as parseLegacy, format } from 'node:url';
const first = legacy.parse('http://example.test/a').pathname;
const second = raw.parse('/static').pathname;
const third = parseLegacy('https://example.test/').href;
console.log(format({ pathname: first }), second, third);
