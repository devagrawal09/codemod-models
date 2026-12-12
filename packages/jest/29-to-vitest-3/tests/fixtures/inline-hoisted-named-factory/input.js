import { jest, test, expect } from "@jest/globals";
import { get } from "./db";
jest.mock("./db", () => ({get: jest.fn()}));
test("mock", () => expect(get()).toBeUndefined());
