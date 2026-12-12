import { describe, it, vi } from "vitest";
describe('client', () => {
  it('returns a value', async () => {
    const fetchData = vi.fn().mockResolvedValue({ok: true});
    await fetchData();
  });
});
