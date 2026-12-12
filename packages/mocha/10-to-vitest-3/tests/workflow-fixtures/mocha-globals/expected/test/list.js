import { describe, beforeEach, it } from "vitest";
import { createRequire as createVitestRequire } from "node:module";
const require = createVitestRequire(import.meta.url);
var assert = require('node:assert/strict');
describe('list', () => {
  beforeEach(() => {});
  it('is empty', () => { assert.equal([].length, 0); });
});
