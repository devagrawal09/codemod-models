import { expect, it, vi } from "vitest";
it("calls", () => expect(vi.fn()()).toBeUndefined());
