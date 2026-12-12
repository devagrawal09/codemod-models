import { vi, test, expect } from "vitest";
import { get } from "./db";
vi.mock("./db", () => ({get: vi.fn()}));
test("mock", () => expect(get()).toBeUndefined());
