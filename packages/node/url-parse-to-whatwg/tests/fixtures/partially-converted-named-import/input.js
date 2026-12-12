import { parse } from 'node:url';
export const known = parse('https://example.test/').pathname;
export const runtime = (input) => parse(input);
