import { describe, it, expect } from "vitest";
describe('messages', () => {
  it('checks values', () => {
    expect(a).toBe(true);
    expect(b).toBeUndefined();
    expect((c) != null).toBe(true);
    expect((d) != null).not.toBe(true);
    expect(values).toHaveLength(2);
    expect('ab').toContain('a');
    expect(input).toMatch(/a/);
    expect(config).toStrictEqual({a: [1]});
  });
});
