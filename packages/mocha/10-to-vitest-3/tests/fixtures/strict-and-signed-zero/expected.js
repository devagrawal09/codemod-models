import { describe, it, expect as check } from "vitest";
describe('equality', () => {
  it('compares', () => {
    check(message()).toBe('ok');
    check((-0) === (0)).toBe(true);
    check((a) === (b)).not.toBe(true);
  });
});
