import { describe, it, expect } from "vitest";
describe('assert exceptions', () => {
  it('supports direct throw matchers', () => {
    expect(f).toThrow();
    expect(g).toThrow('invalid');
    expect(h).not.toThrow(/important/);
  });
});
