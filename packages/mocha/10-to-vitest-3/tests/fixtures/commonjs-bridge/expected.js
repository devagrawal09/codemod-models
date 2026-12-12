'use strict';
import { describe, it, expect } from "vitest";
import { createRequire as createVitestRequire } from "node:module";
const require = createVitestRequire(import.meta.url);
const path = require('node:path');
describe('module', () => {
  it('still has local require', () => {
    expect(path.basename('/a/b')).toBe('b');
  });
});
