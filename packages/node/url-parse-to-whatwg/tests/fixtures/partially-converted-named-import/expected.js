import { URL as CodemodURL } from 'node:url';
import { parse } from 'node:url';
export const known = new CodemodURL('https://example.test/').pathname;
export const runtime = (input) => /* TODO(node-url-parse): Verify absolute URL or base and normalization before using new URL(). */ parse(input);
