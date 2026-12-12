import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";

import assert from 'node:assert/strict';

describe('runner migration', () => {
  let service;
  beforeEach(() => {
    service = { get: () => 'original' };
  });
  afterEach(() => {
    service = null;
  });

  it('retains strict-equality and ordinary assertion behavior', () => {
    expect((-0) === (0)).toBe(true);
    expect((NaN) === (NaN)).not.toBe(true);
    expect({ items: [1] }).toStrictEqual({ items: [1] });
    expect([1, 2]).toHaveLength(2);
    expect('test suite').toContain('suite');
    expect('TODO: test').toMatch(/test$/);
    expect((null) != null).not.toBe(true);
    expect(() => { throw new Error('invalid input'); }).toThrow('invalid');
  });

  it('keeps equivalent mock values', async () => {
    const read = vi.fn().mockResolvedValue({ ok: true });
    assert.deepEqual(await read(), { ok: true });
    const replacement = vi.spyOn(service, 'get').mockImplementation(() => undefined);
    assert.equal(service.get(), undefined);
    replacement.mockRestore();
    assert.equal(service.get(), 'original');
  });
});
