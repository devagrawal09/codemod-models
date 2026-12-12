import { expect, it, jest } from "@jest/globals";
it("calls", () => expect(jest.fn()()).toBeUndefined());
