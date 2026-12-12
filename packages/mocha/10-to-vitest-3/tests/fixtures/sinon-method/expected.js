import { describe, it, vi } from "vitest";
describe('client', () => {
  it('replaces a method', () => {
    const replacement = vi.spyOn(service, 'get').mockImplementation(() => undefined);
    service.get();
    replacement.mockRestore();
  });
});
