// TODO(mocha-to-vitest): Review files that mix Vitest and legacy test APIs.
import { it } from 'mocha';
import { expect } from 'vitest';
it('mixed', () => { expect(3).toBe(3); });
