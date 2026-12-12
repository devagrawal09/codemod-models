import * as raw from 'node:url';
import legacy, { URL as CodemodURL, format } from 'node:url';
const first = new legacy.URL('http://example.test/a').pathname;
const second = new raw.URL('/static', "http://codemod.invalid").pathname;
const third = new CodemodURL('https://example.test/').href;
console.log(format({ pathname: first }), second, third);
