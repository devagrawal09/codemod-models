import { vi } from "vitest";
test("uses configured Jest globals", () => { expect(vi.fn()()).toBeUndefined(); });
